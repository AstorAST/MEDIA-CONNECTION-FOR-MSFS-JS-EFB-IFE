const express = require('express');
const axios = require('axios');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const app = express();
const PORT = 3001;
const NETEASE_API = 'http://localhost:3000';

let currentProcess = null;
let currentSongId = null;
let currentSongName = null;
let currentAudioUrl = null;
let playlist = [];
let currentIndex = -1;
let isPlaying = false;
let isPaused = false;
let isUserStopped = false;
let lastPlayedId = null;
let lastPlayedTime = 0;
let neteaseCookie = '';
let currentPosition = 0;
let duration = 0;
let playbackStartedAt = 0;
let currentVolume = 80; // 0-100, applied to WMP.settings.volume on every (re)launch

app.use(express.json({ limit: '2mb' }));
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function extractCookie(response) {
  const setCookie = response.headers && response.headers['set-cookie'];
  if (Array.isArray(setCookie) && setCookie.length) {
    return setCookie.map(v => v.split(';')[0]).join('; ');
  }
  return '';
}
function mergeCookie(clientCookie) {
  return clientCookie || neteaseCookie || '';
}
function safeName(v) { return String(v || '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 100); }

async function neteaseRequest(reqPath, method = 'GET', params = {}, body = undefined, clientCookie = '') {
  const headers = { 'User-Agent': 'Mozilla/5.0 EFB-Netease-Bridge' };
  const cookie = mergeCookie(clientCookie);
  if (cookie) headers.Cookie = cookie;
  const url = NETEASE_API + (reqPath.startsWith('/') ? reqPath : '/' + reqPath);
  const config = { method, url, params, data: body, headers, timeout: 15000, validateStatus: () => true };
  const response = await axios(config);
  const newCookie = extractCookie(response);
  if (newCookie) neteaseCookie = newCookie;
  return { status: response.status, data: response.data, cookie: neteaseCookie };
}

// Request flow: EFB -> player.js -> NetEase API -> player.js -> EFB.
app.all(/^\/netease\/(.*)/, async (req, res) => {
  try {
    const apiPath = '/' + req.params[0];
    const params = { ...(req.query || {}) };
    const clientCookie = params.cookie || '';
    delete params.cookie;
    const result = await neteaseRequest(apiPath, req.method, params, req.body, clientCookie);
    // The underlying Netease API only sometimes echoes the login cookie inside the JSON
    // body (its behavior differs by deployment). player.js itself always captures it from
    // the raw Set-Cookie header (see extractCookie/neteaseRequest), so make sure that
    // captured cookie is always exposed back to the EFB frontend as `data.cookie`. Without
    // this, the frontend has no way to persist the session, so it can never re-request the
    // logged-in profile/playlists after a successful login.
    let payload = result.data;
    if (payload && typeof payload === 'object' && !Array.isArray(payload) && result.cookie && !payload.cookie) {
      payload = { ...payload, cookie: result.cookie };
    }
    res.status(result.status >= 400 ? result.status : 200).json(payload);
  } catch (e) {
    res.status(502).json({ code: 502, message: 'Failed to connect to the NetEase API', error: e.message });
  }
});

app.get('/bridge/status', (req, res) => {
  res.json({
    success: true,
    bridge: true,
    neteaseApi: NETEASE_API,
    loggedIn: !!neteaseCookie,
    isPlaying,
    isPaused,
    songId: currentSongId,
    songName: currentSongName,
    currentTime: isPlaying ? currentPosition + (Date.now() - playbackStartedAt) / 1000 : currentPosition,
    duration,
    playlist,
    currentIndex
  });
});

// A mainland-China IP to hand to the underlying Netease API for the paid-content endpoints.
// NetEase's own servers reject/limit /song/url(/v1) for VIP-only tracks when the request
// looks like it's coming from outside mainland China, even with a fully valid, logged-in
// VIP cookie - this is a common reason logged-in VIP accounts still cannot play tracks for anyone
// self-hosting NeteaseCloudMusicApi outside China. Passing realIP works around that check
// for the interfaces that support it.
const NETEASE_REAL_IP = '116.25.146.177';

async function getAudioUrl(id) {
  if (!neteaseCookie) {
    console.warn(`[Bridge] No logged-in NetEase cookie was detected; VIP/paid tracks may not have a playback URL (song ${id})`);
  }
  const levels = ['standard', 'higher', 'exhigh'];
  for (const level of levels) {
    const r = await neteaseRequest('/song/url/v1', 'GET', { id, level, realIP: NETEASE_REAL_IP, cookie: neteaseCookie });
    const item = r.data && r.data.data && r.data.data[0];
    if (item && item.url) {
      if (item.freeTrialInfo) {
        // A url IS returned, but it's only a ~30s preview clip - this means the request
        // was authenticated but NOT recognized as entitled to the full VIP track (account
        // has no active VIP membership, or the geo/anti-crawler check above still failed).
        console.warn(`[Bridge] Song ${id} returned only a preview clip (freeTrialInfo). The account may not have an active VIP membership, or the request may still be identified as outside mainland China.`, item.freeTrialInfo);
      }
      return item.url;
    }
    if (item && item.code && item.code !== 200) {
      console.warn(`[Bridge] /song/url/v1 level=${level} for song ${id} returned code=${item.code} without a playback URL`);
    }
  }
  const r2 = await neteaseRequest('/song/url', 'GET', { id, br: 320000, realIP: NETEASE_REAL_IP, cookie: neteaseCookie });
  const item2 = r2.data && r2.data.data && r2.data.data[0];
  if (item2 && item2.url) return item2.url;
  console.error(`[Bridge] Failed to obtain an audio URL for song ${id}. Login status: ${neteaseCookie ? 'logged in (cookie present)' : 'not logged in'}; if logged in and playback still fails, the account may not have a valid VIP membership or NetEase may identify the request as outside mainland China.`);
  return null;
}

function stopProcessOnly() {
  if (currentProcess) {
    try { spawn('taskkill', ['/pid', String(currentProcess), '/f', '/t'], { stdio: 'ignore' }); } catch (_) {}
    currentProcess = null;
  }
}

function stopPlay() {
  isUserStopped = true;
  stopProcessOnly();
  isPlaying = false;
  isPaused = false;
  setTimeout(() => { isUserStopped = false; }, 300);
}

async function launchWmp(audioUrl, id, name, startPosition = 0) {
  stopProcessOnly();
  await sleep(200);
  const safeStart = Math.max(0, Number(startPosition) || 0);
  const vbsScript = `
Dim wmp
Set wmp = CreateObject("WMPlayer.OCX")
wmp.settings.volume = ${Math.max(0, Math.min(100, Math.round(currentVolume)))}
Dim media
Set media = wmp.newMedia("${String(audioUrl).replace(/"/g, '""')}")
wmp.currentPlaylist.clear()
wmp.currentPlaylist.appendItem(media)
wmp.controls.play()
Dim waitTries
waitTries = 0
Do While wmp.playState <> 3 And waitTries < 100
    WScript.Sleep 100
    waitTries = waitTries + 1
Loop
If ${safeStart} > 0 Then
    Dim durTries
    durTries = 0
    Do While wmp.currentMedia.duration <= 0 And durTries < 50
        WScript.Sleep 100
        durTries = durTries + 1
    Loop
    On Error Resume Next
    wmp.controls.currentPosition = ${safeStart}
    On Error Goto 0
End If
Do While wmp.playState <> 1
    WScript.Sleep 500
Loop
`;
  const vbsPath = path.join(os.tmpdir(), `efb_netease_${Date.now()}_${safeName(name)}.vbs`);
  fs.writeFileSync(vbsPath, vbsScript, 'utf8');
  const child = spawn('cscript', ['//Nologo', vbsPath], { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  currentProcess = child.pid;
  currentSongId = id;
  currentSongName = name || '';
  currentAudioUrl = audioUrl;
  currentPosition = Number(startPosition) || 0;
  playbackStartedAt = Date.now();
  isPlaying = true;
  isPaused = false;
  child.on('exit', () => {
    if (currentProcess !== child.pid) return;
    currentProcess = null;
    if (isUserStopped || isPaused) return;
    currentPosition = Math.max(currentPosition, (Date.now() - playbackStartedAt) / 1000 + currentPosition);
    isPlaying = false;
    if (playlist.length && currentIndex >= 0) {
      const nextIndex = currentIndex + 1;
      if (nextIndex < playlist.length) {
        currentIndex = nextIndex;
        const next = playlist[currentIndex];
        playSongById(next.id, next.name, next.dt ? Number(next.dt) / 1000 : undefined).catch(() => {});
      }
    }
  });
  setTimeout(() => { try { fs.unlinkSync(vbsPath); } catch (_) {} }, 10000);
}

async function playSongById(id, name, durationSeconds) {
  if (!id) return false;
  const now = Date.now();
  if (lastPlayedId === String(id) && now - lastPlayedTime < 500) return false;
  lastPlayedId = String(id); lastPlayedTime = now;
  try {
    isUserStopped = false;
    const url = await getAudioUrl(id);
    if (!url) throw new Error('Unable to obtain an audio URL');
    duration = Number(durationSeconds) > 0 ? Number(durationSeconds) : 0;
    await launchWmp(url, id, name);
    return true;
  } catch (e) {
    isPlaying = false;
    isPaused = false;
    console.error('[Playback error]', e.message);
    return false;
  }
}

// EFB playback commands
app.get('/play', async (req, res) => {
  const id = req.query.id;
  const name = req.query.name || '';
  const durationSeconds = req.query.duration !== undefined
    ? Number(req.query.duration)
    : (req.query.dt !== undefined ? Number(req.query.dt) / 1000 : undefined);
  const ok = await playSongById(id, name, durationSeconds);
  res.json({ success: ok, action: 'play', songId: currentSongId, songName: currentSongName, isPlaying, duration });
});

app.get('/pause', (req, res) => {
  if (!currentSongId) return res.json({ success: false, message: 'No current song' });
  // WMP is hosted by the detached cscript process, so killing that process cannot be a real pause.
  // We keep the song identity and restart from the saved logical position on resume.
  if (isPlaying) currentPosition += Math.max(0, (Date.now() - playbackStartedAt) / 1000);
  isPaused = true;
  isPlaying = false;
  stopProcessOnly();
  res.json({ success: true, action: 'pause', songId: currentSongId, songName: currentSongName, isPaused: true });
});

app.get('/resume', async (req, res) => {
  if (!currentSongId || !currentAudioUrl) return res.json({ success: false, message: 'No resumable song' });
  try {
    await launchWmp(currentAudioUrl, currentSongId, currentSongName, currentPosition);
    res.json({ success: true, action: 'resume', songId: currentSongId, songName: currentSongName, isPlaying: true });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.get('/seek', async (req, res) => {
  const position = Math.max(0, Number(req.query.position) || 0);
  if (!currentSongId || !currentAudioUrl) return res.json({ success: false, message: 'No current song' });
  currentPosition = position;
  try { await launchWmp(currentAudioUrl, currentSongId, currentSongName, position); res.json({ success: true, action: 'seek', currentTime: currentPosition, isPlaying: true }); }
  catch (e) { res.status(500).json({ success: false, message: e.message }); }
});
app.get('/volume', async (req, res) => {
  const value = Math.max(0, Math.min(1, Number(req.query.value) || 0));
  currentVolume = Math.round(value * 100);
  // WMP is hosted inside a separate detached process with no IPC channel, so live volume
  // changes are applied by relaunching at the current logical position with the new volume baked in.
  if (isPlaying && currentSongId && currentAudioUrl && !isPaused) {
    const pos = currentPosition + Math.max(0, (Date.now() - playbackStartedAt) / 1000);
    try { await launchWmp(currentAudioUrl, currentSongId, currentSongName, pos); }
    catch (_) { /* keep old volume applied on next natural (re)launch */ }
  }
  res.json({ success: true, volume: value });
});

app.get('/stop', (req, res) => { stopPlay(); res.json({ success: true, action: 'stop' }); });

app.get('/next', async (req, res) => {
  if (!playlist.length) return res.json({ success: false, message: 'The playlist is empty' });
  currentIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % playlist.length;
  const s = playlist[currentIndex];
  const ok = await playSongById(s.id, s.name, s.dt ? Number(s.dt) / 1000 : undefined);
  res.json({ success: ok, action: 'next', song: s, currentIndex });
});
app.get('/previous', async (req, res) => {
  if (!playlist.length) return res.json({ success: false, message: 'The playlist is empty' });
  currentIndex = currentIndex <= 0 ? playlist.length - 1 : currentIndex - 1;
  const s = playlist[currentIndex];
  const ok = await playSongById(s.id, s.name, s.dt ? Number(s.dt) / 1000 : undefined);
  res.json({ success: ok, action: 'previous', song: s, currentIndex });
});
app.get('/status', (req, res) => res.json({
  success: true,
  isPlaying,
  isPaused,
  songId: currentSongId,
  songName: currentSongName,
  currentTime: isPlaying ? currentPosition + (Date.now() - playbackStartedAt) / 1000 : currentPosition,
  duration,
  playlist,
  currentIndex
}));

// Commands from the EFB can update the bridge queue.
app.post('/queue', (req, res) => {
  playlist = Array.isArray(req.body?.playlist) ? req.body.playlist : [];
  currentIndex = Number.isInteger(req.body?.currentIndex) ? req.body.currentIndex : -1;
  res.json({ success: true, playlist, currentIndex });
});

// Explicit login endpoint; cookie is captured in player.js and reused for later API requests.
app.get('/login/cellphone', async (req, res) => {
  try {
    const params = {};
    for (const k of ['phone', 'password', 'countrycode', 'md5_password', 'captcha']) {
      if (req.query[k] !== undefined && req.query[k] !== '') params[k] = req.query[k];
    }
    if (!params.phone) return res.status(400).json({ code: 400, message: 'Phone number is required' });
    const result = await neteaseRequest('/login/cellphone', 'GET', params, undefined, req.query.cookie || '');
    let payload = result.data;
    if (payload && typeof payload === 'object' && !Array.isArray(payload) && result.cookie && !payload.cookie) {
      payload = { ...payload, cookie: result.cookie };
    }
    res.status(result.status >= 400 ? result.status : 200).json(payload);
  } catch (e) { res.status(502).json({ code: 502, message: e.message }); }
});

app.get('/captcha/sent', async (req, res) => {
  try {
    const params = {};
    ['phone', 'ctcode', 'countrycode'].forEach(k => { if (req.query[k]) params[k] = req.query[k]; });
    if (!params.phone) return res.status(400).json({ code: 400, message: 'Phone number is required' });
    const result = await neteaseRequest('/captcha/sent', 'GET', params, undefined, req.query.cookie || '');
    res.status(result.status >= 400 ? result.status : 200).json(result.data);
  } catch (e) { res.status(502).json({ code: 502, message: e.message }); }
});

app.get('/netease-cookie/status', (req, res) => res.json({ success: true, hasCookie: !!neteaseCookie }));
app.get('/netease-cookie/clear', (req, res) => { neteaseCookie = ''; res.json({ success: true }); });
// Lets the EFB frontend hand the bridge an already-obtained Netease cookie (e.g. pasted from
// a phone/browser session) so it becomes the bridge's single authoritative session cookie,
// used automatically by every subsequent /netease/* request via mergeCookie().
app.post('/netease-cookie/import', async (req, res) => {
  const c = (req.body && req.body.cookie) || '';
  if (!c || c.indexOf('MUSIC_U') === -1) {
    return res.status(400).json({ success: false, message: 'MUSIC_U was not found in the cookie. Please verify that it is complete.' });
  }
  neteaseCookie = c;
  try {
    const check = await neteaseRequest('/login/status', 'GET', {}, undefined, neteaseCookie);
    const profile = check.data && check.data.data && check.data.data.profile;
    if (!profile) {
      neteaseCookie = '';
      return res.status(400).json({ success: false, message: 'Cookie is invalid or expired' });
    }
    res.json({ success: true, profile });
  } catch (e) {
    neteaseCookie = '';
    res.status(502).json({ success: false, message: e.message });
  }
});

// Legacy search endpoint retained for existing EFB functionality.
app.get('/search', async (req, res) => {
  if (!req.query.keywords) return res.status(400).json({ error: 'Search keywords are required' });
  try {
    const result = await neteaseRequest('/cloudsearch', 'GET', { keywords: req.query.keywords, limit: req.query.limit || 50 }, undefined, req.query.cookie || '');
    res.status(result.status >= 400 ? result.status : 200).json(result.data);
  } catch (e) { res.status(502).json({ error: e.message }); }
});

// Console controls are intentionally ASCII-only for GT/terminal compatibility.
if (process.stdin.isTTY) {
  readline.emitKeypressEvents(process.stdin);
  try { process.stdin.setRawMode(true); } catch (_) {}
  process.stdin.resume();
  process.stdin.on('keypress', async (str, key) => {
    if (key?.ctrl && key.name === 'c') { stopPlay(); process.exit(0); }
    if (key?.name === '+' || key?.name === '=') {
      if (isPlaying) { isPaused = true; isPlaying = false; stopProcessOnly(); }
      else if (currentSongId) await playSongById(currentSongId, currentSongName);
    }
    if (key?.name === 'q') { stopPlay(); process.exit(0); }
  });
}

app.listen(PORT, () => {
  console.log(`[Bridge] EFB player bridge: http://localhost:${PORT}`);
  console.log(`[Bridge] Netease API: ${NETEASE_API}`);
  console.log('[Bridge] Flow: EFB -> player.js -> Netease API -> player.js -> EFB');
});
//Copyrights (c) 2026 ASTSIM