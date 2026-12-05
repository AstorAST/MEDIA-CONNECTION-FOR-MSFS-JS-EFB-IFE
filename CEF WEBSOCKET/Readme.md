# CEF WebSocket Bridge

This folder contains the CEF browser WebSocket bridge and the supporting HTTP proxy.

- `ws-server.js` streams CEF screenshots to EFB clients and forwards mouse, keyboard, navigation, and resize input.
- `proxy.js` forwards Chrome DevTools Protocol requests to CEF.
- `cef_binary/` is not included in this folder and must be supplied separately.
- The Player application is maintained separately and is not located in this CEF folder.

## Requirements

- Windows
- Node.js 20 or later
- A CEF build containing `cefclient.exe`
- The remote Player application already running on its configured address
- Microsoft Flight Simulator, only when testing the complete EFB integration

Verify Node.js:

node --version
npm --version


## Required CEF Layout

Place the CEF binary package in this folder:

CEF WEBSOCKET\
├─ Readme.md
├─ package.json
├─ proxy.js
├─ ws-server.js
└─ cef_binary\
   └─ Release\
      └─ cefclient.exe


The bridge will not work if `cefclient.exe` or `cef_binary\Release` is missing.

## Install Dependencies

Open Command Prompt or PowerShell in this folder, then run:

npm install

## Start CEF

Start CEF with remote debugging enabled:

cef_binary\Release\cefclient.exe ^
  --url=https://www.bing.com ^
  --remote-debugging-port=9222 ^
  --remote-allow-origins=* ^
  --no-sandbox

CEF must remain open. Do not minimize it if live screenshots are required.

Confirm that CEF exposes a page target:

http://localhost:9222/json/list

## Start the WebSocket Bridge

In this folder, run:

npm start


This starts `ws-server.js` on port `2333` by default.

## Start the Optional HTTP Proxy

The HTTP proxy is started separately:

node proxy.js

It listens on port `2335` and forwards CDP requests to CEF port `9222`.

## Service Addresses

| Service | Address |
| --- | --- |
| WebSocket stream | `ws://localhost:2333/stream` |
| Health check | `http://localhost:2333/api/health` |
| Navigation API | `POST http://localhost:2333/api/navigate` |
| CDP HTTP proxy | `http://localhost:2335` |
| CEF CDP endpoint | `http://localhost:9222` |

## Environment Variables

Configure the bridge before starting `ws-server.js`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `CEF_DEBUG_PORT` | `9222` | CEF CDP port |
| `EFB_BROWSER_PORT` | `2333` | WebSocket bridge port |
| `EFB_BROWSER_HOME` | `https://www.bing.com` | Initial URL |
| `EFB_BROWSER_FRAME_MS` | `16` | Screenshot interval |
| `EFB_BROWSER_JPEG_QUALITY` | `60` | JPEG quality |

PowerShell example:

```powershell
$env:CEF_DEBUG_PORT="9222"
$env:EFB_BROWSER_PORT="2333"
$env:EFB_BROWSER_HOME="https://www.bing.com"
$env:EFB_BROWSER_FRAME_MS="33"
$env:EFB_BROWSER_JPEG_QUALITY="70"
npm start
```

Command Prompt example:

```bat
set CEF_DEBUG_PORT=9222
set EFB_BROWSER_PORT=2333
set EFB_BROWSER_HOME=https://www.bing.com
set EFB_BROWSER_FRAME_MS=33
set EFB_BROWSER_JPEG_QUALITY=70
npm start
```

## Verify the Bridge

Open:

```text
http://localhost:2333/api/health
```

A successful response has the following shape:

```json
{
  "ok": true,
  "connected": true,
  "url": "https://www.bing.com",
  "fps": 60,
  "targetFps": 60,
  "viewport": {
    "width": 1024,
    "height": 680
  }
}
```

Navigate to another page:

```bat
curl -X POST http://localhost:2333/api/navigate ^
  -H "Content-Type: application/json" ^
  -d "{\"url\":\"https://www.google.com\"}"
```

## Player

The Player application is not included in this folder. It must be started and configured separately from the CEF bridge.

When integrating both parts:

1. Start the Player using its own instructions.
2. Start CEF with CDP enabled on port `9222`.
3. Start `ws-server.js`.
4. Configure the CEF/EFB client to connect to `ws://localhost:2333/stream`.

Do not copy Player files into this directory unless they are intentionally part of a separate deployment layout.

## Troubleshooting

### CEF is not connected

Check the following:

1. CEF is still running.
2. CEF was started with `--remote-debugging-port=9222`.
3. `http://localhost:9222/json/list` is accessible.
4. `CEF_DEBUG_PORT` matches the CEF debugging port.

### `cef_binary` or `cefclient.exe` is missing

Confirm this layout exists:

```text
CEF WEBSOCKET\
└─ cef_binary\
   └─ Release\
      └─ cefclient.exe
```

### Port 2333 is already in use

Set a different browser port before starting the server:

```bat
set EFB_BROWSER_PORT=2340
npm start
```

Update all WebSocket and HTTP client addresses to use port `2340`.

### Port 2335 is already in use

Stop the process using port `2335`, or configure and start the proxy with an available port in `proxy.js`.

### Port 9222 is already in use

Choose one CEF debugging port and update the two relevant settings:

```bat
cef_binary\Release\cefclient.exe --remote-debugging-port=9230
set CEF_DEBUG_PORT=9230
npm start
```

### Frames are not updating

- Do not minimize CEF.
- Confirm at least one client is connected to `/stream`.
- Open `/api/health` and verify `connected` is `true`.
- Check the CEF CDP page list.
- Restart CEF and `ws-server.js` if the CDP connection remains lost.

---

Copyright © 2026 ASTteam
