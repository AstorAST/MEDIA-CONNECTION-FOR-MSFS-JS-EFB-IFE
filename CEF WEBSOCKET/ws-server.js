// Load the HTTP and WebSocket dependencies used by the EFB browser bridge.
const express = require('express');
const http = require('http');
const os = require('os');
const WebSocket = require('ws');

// Read server, browser, capture, and image settings from environment variables.
const CEF_DEBUG_PORT = Number(process.env.CEF_DEBUG_PORT || 9222);
const PORT = Number(process.env.EFB_BROWSER_PORT || 2333);
const DEFAULT_URL = process.env.EFB_BROWSER_HOME || 'https://www.bing.com';
const FRAME_INTERVAL_MS = Number(process.env.EFB_BROWSER_FRAME_MS || 16);
const JPEG_QUALITY = Number(process.env.EFB_BROWSER_JPEG_QUALITY || 60);

// Create the Express application, HTTP server, and WebSocket server.
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ noServer: true });

// Keep the current Chrome DevTools Protocol connection and browser state here.
let cdpSocket = null;
let cdpTargetUrl = null;
let cdpId = 0;
const pending = new Map();
const viewers = new Set();
let captureTimer = null;
let viewport = { width: 1024, height: 680 };
let currentUrl = DEFAULT_URL;
let lastFrameAt = 0;
let captureInProgress = false;
let mainFrameId = null;
let heartbeatInterval = null;
let consecutiveTimeouts = 0;
let lastSuccessfulCapture = Date.now();
let isNavigating = false;
let frameCount = 0;
let lastFpsTime = Date.now();
let currentFps = 0;
let lastUserInteraction = Date.now();
let isReloading = false;
let reloadTimeout = null;
let currentTargetId = null;
let pageCheckInterval = null;

// Parse JSON request bodies with a bounded payload size.
app.use(express.json({ limit: '1mb' }));
// Add permissive CORS headers so local EFB clients can call the API.
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});

// Return the first non-internal IPv4 address, or localhost as a fallback.
function getLocalIPv4() {
    const nets = os.networkInterfaces();
    for (const items of Object.values(nets)) {
        for (const item of items || []) {
            if (item.family === 'IPv4' && !item.internal) return item.address;
        }
    }
    return '127.0.0.1';
}

// Fetch and decode JSON from an HTTP endpoint.
async function fetchJson(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return response.json();
}

// Get CEF browser targets that expose a page WebSocket debugger URL.
async function getAllPages() {
    try {
        const list = await fetchJson(`http://127.0.0.1:${CEF_DEBUG_PORT}/json/list`);
        return list.filter(target => target.type === 'page' && target.webSocketDebuggerUrl);
    } catch (error) {
        console.error('[CDP] Failed to get pages:', error.message);
        return [];
    }
}

// Select the newest available page by its target ID.
async function getNewestPage() {
    const pages = await getAllPages();
    if (pages.length === 0) return null;
    
    let newestPage = pages[0];
    let maxId = pages[0].id;
    for (const page of pages) {
        if (page.id > maxId) {
            maxId = page.id;
            newestPage = page;
        }
    }
    return newestPage;
}

// Detect a newly created or opened CEF page and switch the CDP connection to it.
async function checkAndSwitch() {
    try {
        const newestPage = await getNewestPage();
        if (!newestPage) return;
        
        if (newestPage.id !== currentTargetId) {
            console.log('[CDP] Switching to new page:', newestPage.url);
            
            if (cdpSocket) {
                try { cdpSocket.close(); } catch(e) {}
                cdpSocket = null;
            }
            
            currentTargetId = newestPage.id;
            currentUrl = newestPage.url;
            cdpTargetUrl = null;
            
            broadcast({ type: 'url', url: currentUrl });
            broadcast({ type: 'status', connected: false, message: 'Switching page...' });
            
            setTimeout(() => {
                connectCdp().catch(console.error);
            }, 300);
        }
    } catch (err) {
        console.error('[CDP] checkAndSwitch error:', err);
    }
}

// Find an existing CEF page or create a new one for the default URL.
async function getCdpUrl() {
    try {
        const pages = await getAllPages();
        let targetPage = null;
        
        if (pages.length > 0) {
            let newestPage = pages[0];
            for (const page of pages) {
                if (page.id > newestPage.id) {
                    newestPage = page;
                }
            }
            targetPage = newestPage;
        }
        
        if (targetPage) {
            currentTargetId = targetPage.id;
            currentUrl = targetPage.url;
            console.log('[CDP] Using page:', currentUrl);
            return targetPage.webSocketDebuggerUrl;
        }

        const created = await fetchJson(
            `http://127.0.0.1:${CEF_DEBUG_PORT}/json/new?${encodeURIComponent(DEFAULT_URL)}`,
            { method: 'PUT' }
        );
        if (!created.webSocketDebuggerUrl) throw new Error('CEF did not expose a page target');
        currentTargetId = created.id;
        currentUrl = created.url;
        console.log('[CDP] Created new page:', created.url);
        return created.webSocketDebuggerUrl;
    } catch (error) {
        console.error('[CDP] Failed to get URL:', error.message);
        throw error;
    }
}

// Periodically check for page changes without spawning duplicate intervals.
function startPageChecker() {
    if (pageCheckInterval) clearInterval(pageCheckInterval);
    pageCheckInterval = setInterval(() => {
        checkAndSwitch().catch(console.error);
    }, 500);
}

// Stop the periodic page-change checker.
function stopPageChecker() {
    if (pageCheckInterval) {
        clearInterval(pageCheckInterval);
        pageCheckInterval = null;
    }
}
// Install a small in-page anti-detection patch without changing the native User-Agent.
function getAntiDetectionScript() {
    return `
        (function() {
            if (window._efb_patched) return;
            window._efb_patched = true;
            
            if (navigator.webdriver) {
                Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
            }
            
            var cdcVars = ['cdc_adoQpoasnfa76pfcZLmcfl_Array', 'cdc_adoQpoasnfa76pfcZLmcfl_Promise', 'cdc_adoQpoasnfa76pfcZLmcfl_Symbol'];
            cdcVars.forEach(function(v) {
                if (window[v]) delete window[v];
            });
        })();
    `;
}

async function connectCdp() {
    // Resolve the current CEF target before opening or reusing a CDP socket.
    const wsUrl = await getCdpUrl();
    if (cdpSocket && cdpSocket.readyState === WebSocket.OPEN && cdpTargetUrl === wsUrl) return;

    // Close an existing socket before switching to the resolved target.
    if (cdpSocket) {
        try { cdpSocket.close(); } catch(e) {}
        cdpSocket = null;
    }
    cdpTargetUrl = wsUrl;

    await new Promise((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        const timeout = setTimeout(() => reject(new Error('CEF debug socket timeout')), 8000);

        // Mark the CDP connection ready after the WebSocket opens.
        ws.on('open', () => {
            clearTimeout(timeout);
            cdpSocket = ws;
            consecutiveTimeouts = 0;
            console.log('[CDP] Connected');
            resolve();
        });

        ws.on('message', (raw) => {
            try {
                const message = JSON.parse(raw.toString());
                // Resolve or reject a pending CDP request by its numeric ID.
                if (message.id && pending.has(message.id)) {
                    const entry = pending.get(message.id);
                    pending.delete(message.id);
                    if (message.error) entry.reject(new Error(message.error.message));
                    else entry.resolve(message.result || {});
                }
                
                // Update navigation state when a top-level page frame finishes changing.
                if (message.method === 'Page.frameNavigated' && message.params && message.params.frame) {
                    const frame = message.params.frame;
                    if (!frame.parentId || frame.id === mainFrameId) {
                        currentUrl = frame.url;
                        isNavigating = false;
                        broadcast({ type: 'url', url: currentUrl });
                        broadcast({ type: 'loading', loading: false });
                        setTimeout(async () => {
                            try { await cdp('Runtime.evaluate', { expression: getAntiDetectionScript() }); } catch(e) {}
                        }, 1000);
                    }
                }
                
                // Clear loading and reload state after the browser load event fires.
                if (message.method === 'Page.loadEventFired') {
                    broadcast({ type: 'loading', loading: false });
                    isNavigating = false;
                    if (reloadTimeout) clearTimeout(reloadTimeout);
                    isReloading = false;
                    setTimeout(async () => {
                        try { await cdp('Runtime.evaluate', { expression: getAntiDetectionScript() }); } catch(e) {}
                    }, 500);
                }
            } catch (e) {
                console.error('[CDP] Parse error:', e);
            }
        });

        ws.on('close', () => {
            console.log('[CDP] Disconnected');
            cdpSocket = null;
            cdpTargetUrl = null;
            pending.clear();
            broadcast({ type: 'status', connected: false, message: 'CEF disconnected' });
            if (viewers.size > 0) {
                setTimeout(() => {
                    if (viewers.size > 0) connectCdp().catch(console.error);
                }, 2000);
            }
        });

        ws.on('error', (err) => {
            clearTimeout(timeout);
            console.error('[CDP] Socket error:', err.message);
            reject(err);
        });
    });

    // Enable browser domains and apply the in-page compatibility patch.
    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Network.enable');
    await cdp('Runtime.evaluate', { expression: getAntiDetectionScript() });
    
    // Do not override the User-Agent; keep CEF's native browser identity.
    
    // Cache the main frame ID and URL from the target frame tree.
    const tree = await cdp('Page.getFrameTree').catch(() => null);
    if (tree && tree.frameTree && tree.frameTree.frame) {
        mainFrameId = tree.frameTree.frame.id;
        if (tree.frameTree.frame.url) currentUrl = tree.frameTree.frame.url;
    }
    
    // Apply the current viewport dimensions to the emulated CEF page.
    await cdp('Emulation.setDeviceMetricsOverride', {
        width: viewport.width,
        height: viewport.height,
        deviceScaleFactor: 1,
        mobile: false
    });
    
    // Notify all viewers that the bridge is connected and show the current URL.
    broadcast({ type: 'status', connected: true, message: 'CEF connected' });
    broadcast({ type: 'url', url: currentUrl });
}

function cdp(method, params = {}) {
    // Reject CDP calls immediately when no open browser socket is available.
    if (!cdpSocket || cdpSocket.readyState !== WebSocket.OPEN) {
        return Promise.reject(new Error('CEF is not connected'));
    }

    // Assign a unique request ID and track a five-second response timeout.
    const id = ++cdpId;
    cdpSocket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            if (pending.has(id)) {
                pending.delete(id);
                reject(new Error(`${method} timeout`));
            }
        }, 5000);
        pending.set(id, { resolve, reject: (err) => { clearTimeout(timeout); reject(err); } });
    });
}

function broadcast(payload) {
    // Serialize one payload once and send it to every open viewer.
    const text = JSON.stringify(payload);
    for (const viewer of viewers) {
        if (viewer.readyState === WebSocket.OPEN) viewer.send(text);
    }
}

async function captureFrame() {
    // Stop screenshot capture when no viewer is connected.
    if (!viewers.size) {
        stopCapture();
        return;
    }
    // Avoid overlapping captures or capturing while navigation is active.
    if (captureInProgress) return;
    if (isNavigating) return;
    if (isReloading) return;
    
    captureInProgress = true;
    
    try {
        // Reconnect to CEF if the browser socket was lost.
        if (!cdpSocket || cdpSocket.readyState !== WebSocket.OPEN) {
            await connectCdp().catch(e => {});
        }
        
        if (!cdpSocket || cdpSocket.readyState !== WebSocket.OPEN) {
            throw new Error('CDP not connected');
        }
        
        // Request a JPEG screenshot from the CEF browser surface.
        const result = await cdp('Page.captureScreenshot', {
            format: 'jpeg',
            quality: JPEG_QUALITY,
            fromSurface: true
        });
        
        // Reset failure counters and calculate the rolling frame timestamp.
        lastSuccessfulCapture = Date.now();
        consecutiveTimeouts = 0;
        lastFrameAt = Date.now();
        
        // Recalculate the reported FPS once per second.
        frameCount++;
        const now = Date.now();
        if (now - lastFpsTime >= 1000) {
            currentFps = frameCount;
            frameCount = 0;
            lastFpsTime = now;
        }
        
        // Broadcast the encoded frame and the latest browser metadata.
        broadcast({
            type: 'frame',
            image: 'data:image/jpeg;base64,' + result.data,
            width: viewport.width,
            height: viewport.height,
            url: currentUrl,
            ts: lastFrameAt,
            fps: currentFps
        });
        
    } catch (error) {
        // Count screenshot failures and reset the CDP connection after three failures.
        consecutiveTimeouts++;
        
        if (consecutiveTimeouts >= 3) {
            console.log('[CDP] Resetting connection...');
            if (cdpSocket) {
                try { cdpSocket.close(); } catch(e) {}
                cdpSocket = null;
            }
            consecutiveTimeouts = 0;
        }
    } finally {
        // Allow the next scheduled capture after this attempt completes.
        captureInProgress = false;
    }
}

function startCapture() {
    // Start one chain of timed screenshot captures.
    if (captureTimer) return;
    const tick = async () => {
        await captureFrame();
        if (captureTimer) {
            // Keep the capture loop close to the configured frame interval.
            const now = Date.now();
            const elapsed = now - lastFrameAt;
            const nextDelay = Math.max(0, FRAME_INTERVAL_MS - elapsed);
            captureTimer = setTimeout(tick, nextDelay);
        }
    };
    captureTimer = setTimeout(tick, 0);
}

function stopCapture() {
    // Cancel the next scheduled screenshot capture.
    if (!captureTimer) return;
    clearTimeout(captureTimer);
    captureTimer = null;
}

function startHeartbeat() {
    // Replace any existing heartbeat interval before starting a new one.
    if (heartbeatInterval) clearInterval(heartbeatInterval);
    heartbeatInterval = setInterval(async () => {
        // Evaluate a trivial expression to verify that the CDP connection is responsive.
        if (cdpSocket && cdpSocket.readyState === WebSocket.OPEN) {
            try {
                await cdp('Runtime.evaluate', { expression: '1', returnByValue: true });
            } catch (e) {
                console.log('[CDP] Heartbeat failed');
                if (cdpSocket) {
                    try { cdpSocket.close(); } catch(e2) {}
                    cdpSocket = null;
                }
            }
        }
    }, 15000);
}

async function navigate(url) {
    // Normalize hostnames and bare URLs to a complete HTTP(S) address.
    let target = url;
    if (!/^https?:\/\//i.test(target)) {
        target = 'https://' + target;
    }
    
    // Enter navigation state and ensure the browser is connected.
    console.log('[CDP] Navigating to:', target);
    isNavigating = true;
    
    try {
        await connectCdp();
    } catch (e) {
        broadcast({ type: 'status', connected: false, message: 'CEF connection failed' });
        isNavigating = false;
        return;
    }
    
    // Update the requested URL immediately and notify the viewers.
    currentUrl = target;
    broadcast({ type: 'loading', loading: true });
    broadcast({ type: 'url', url: target });
    
    // Use CDP to navigate, then clear the navigation state after a timeout.
    try {
        await cdp('Page.navigate', { url: target });
        setTimeout(() => {
            isNavigating = false;
            broadcast({ type: 'loading', loading: false });
        }, 5000);
    } catch (error) {
        console.error('[CDP] Navigation error:', error.message);
        isNavigating = false;
        broadcast({ type: 'loading', loading: false });
    }
}

async function navigateHistory(offset) {
    // Read browser history and resolve the entry at the requested offset.
    try {
        const history = await cdp('Page.getNavigationHistory');
        const targetIndex = history.currentIndex + offset;
        const entry = history.entries && history.entries[targetIndex];
        if (!entry) return;
        await cdp('Page.navigateToHistoryEntry', { entryId: entry.id });
        currentUrl = entry.url;
        broadcast({ type: 'url', url: currentUrl });
    } catch (e) {}
}

async function handleInput(message) {
    // Track mouse and keyboard activity for other browser state logic.
    if (message.kind === 'mouse' || message.kind === 'key') {
        lastUserInteraction = Date.now();
    }
    
    if (message.kind === 'resize') {
        // Clamp resize requests to supported viewport dimensions.
        viewport = {
            width: Math.max(320, Math.min(1920, Number(message.width) || 1024)),
            height: Math.max(240, Math.min(1080, Number(message.height) || 680))
        };
        if (cdpSocket && cdpSocket.readyState === WebSocket.OPEN) {
            try {
                // Apply the bounded viewport to CEF emulation.
                await cdp('Emulation.setDeviceMetricsOverride', {
                    width: viewport.width,
                    height: viewport.height,
                    deviceScaleFactor: 1,
                    mobile: false
                });
                console.log('[CDP] Viewport:', viewport.width, 'x', viewport.height);
            } catch (e) {}
        }
        return;
    }

    if (!cdpSocket || cdpSocket.readyState !== WebSocket.OPEN) return;

    if (message.kind === 'mouse') {
        // Clamp pointer coordinates and forward the mouse event to CEF.
        try {
            let x = Number(message.x) || 0;
            let y = Number(message.y) || 0;
            x = Math.max(0, Math.min(viewport.width, x));
            y = Math.max(0, Math.min(viewport.height, y));
            
            await cdp('Input.dispatchMouseEvent', {
                type: message.type,
                x: x,
                y: y,
                button: message.button || 'left',
                buttons: Number(message.buttons) || 0,
                deltaX: Number(message.deltaX) || 0,
                deltaY: Number(message.deltaY) || 0,
                clickCount: Number(message.clickCount) || 1,
                modifiers: Number(message.modifiers) || 0
            });
        } catch (e) {}
        return;
    }

    if (message.kind === 'key') {
        // Insert printable text directly or dispatch a raw keyboard event.
        try {
            if (message.type === 'keyDown' && message.text && message.text.length === 1) {
                await cdp('Input.insertText', { text: message.text });
                return;
            }
            await cdp('Input.dispatchKeyEvent', {
                type: message.type === 'keyDown' ? 'rawKeyDown' : 'keyUp',
                key: message.key || '',
                code: message.code || '',
                windowsVirtualKeyCode: Number(message.keyCode) || 0,
                nativeVirtualKeyCode: Number(message.keyCode) || 0,
                modifiers: Number(message.modifiers) || 0
            });
        } catch (e) {}
        return;
    }

    if (message.kind === 'text' && message.text) {
        // Insert pasted or programmatically typed text through CDP.
        try {
            await cdp('Input.insertText', { text: String(message.text) });
        } catch (e) {}
        return;
    }

    if (message.kind === 'command') {
        // Dispatch navigation and reload commands from the viewer.
        if (message.command === 'navigate') await navigate(message.url || DEFAULT_URL);
        if (message.command === 'reload') {
            try {
                isReloading = true;
                await cdp('Page.reload', { ignoreCache: true });
                broadcast({ type: 'loading', loading: true });
                setTimeout(() => {
                    broadcast({ type: 'loading', loading: false });
                    isReloading = false;
                }, 4000);
            } catch (e) {}
        }
        if (message.command === 'back') await navigateHistory(-1);
        if (message.command === 'forward') await navigateHistory(1);
    }
}

app.get('/api/health', (req, res) => {
    // Report process health, CDP status, FPS, URL, and viewport state.
    res.json({
        ok: true,
        connected: cdpSocket && cdpSocket.readyState === WebSocket.OPEN,
        url: currentUrl,
        fps: currentFps,
        targetFps: Math.round(1000 / FRAME_INTERVAL_MS),
        viewport: viewport
    });
});

app.post('/api/navigate', async (req, res) => {
    // Navigate to the requested URL or fall back to the configured home page.
    try {
        await navigate(req.body.url || DEFAULT_URL);
        res.json({ ok: true });
    } catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});

server.on('upgrade', (req, socket, head) => {
    // Accept upgrades only for the dedicated browser stream path.
    if (req.url !== '/stream') {
        socket.destroy();
        return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws) => {
    // Register a viewer and send a complete initial status snapshot.
    console.log('[WS] Viewer connected');
    viewers.add(ws);
    ws.send(JSON.stringify({
        type: 'status',
        connected: cdpSocket && cdpSocket.readyState === WebSocket.OPEN,
        message: 'EFB stream connected',
        url: currentUrl,
        fps: currentFps,
        viewport: viewport
    }));
    startCapture();
    // Start background services only while at least one viewer is present.
    startHeartbeat();
    startPageChecker();

    ws.on('message', async (raw) => {
        // Decode viewer commands and ignore malformed or ping messages.
        try {
            const msg = JSON.parse(raw.toString());
            if (msg.kind === 'ping') return;
            await handleInput(msg);
        } catch (e) {}
    });

    ws.on('close', () => {
        // Remove the disconnected viewer and stop shared services when none remain.
        console.log('[WS] Viewer disconnected');
        viewers.delete(ws);
        if (!viewers.size) {
            stopCapture();
            if (heartbeatInterval) clearInterval(heartbeatInterval);
            stopPageChecker();
        }
    });
});

server.listen(PORT, '0.0.0.0', () => {
    // Print local and network endpoints plus the effective capture settings.
    console.log('[EFB Browser] http://127.0.0.1:' + PORT);
    console.log('[EFB Browser] http://' + getLocalIPv4() + ':' + PORT);
    console.log('[EFB Browser] Target FPS: ' + Math.round(1000 / FRAME_INTERVAL_MS));
    console.log('[EFB Browser] JPEG Quality: ' + JPEG_QUALITY);
});

// Copyright: ©2026 ASTSIM