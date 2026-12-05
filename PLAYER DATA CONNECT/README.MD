# Player Component

This component provides the local music playback bridge used by the EFB. It forwards music-service requests to the Netease Cloud Music API and controls playback on the Windows computer.

## Important Note

`player.js` uses **api-enhanced-main (Netease Cloud Music)** for music-service logic. Refer to that project when modifying or troubleshooting the upstream API integration.

## Requirements

- Windows, with Windows Media Player components available (`WMPlayer.OCX` and `cscript` are used for playback).
- Node.js.
- The Node.js packages `express` and `axios`.
- The Netease Cloud Music API service running at `http://localhost:3000`.

## Start

From this directory, run:

```powershell
node player.js
```

The bridge listens on port `3001`. The feature launcher starts `player.js` automatically when it starts the EFB services.

## Endpoints

Playback and status endpoints are served from `http://localhost:3001`:

| Endpoint | Purpose |
| --- | --- |
| `GET /play?id=<songId>&name=<name>` | Play a track. An optional `duration` (seconds) or `dt` (milliseconds) may be supplied. |
| `GET /pause` | Pause playback. |
| `GET /resume` | Resume the current track. |
| `GET /seek?position=<seconds>` | Seek to a position in the current track. |
| `GET /volume?value=<0-1>` | Set the playback volume. |
| `GET /stop` | Stop playback. |
| `GET /next` and `GET /previous` | Play the next or previous track in the bridge queue. |
| `POST /queue` | Update the queue with a JSON body containing `playlist` and `currentIndex`. |
| `GET /status` and `GET /bridge/status` | Read playback and bridge status. |
| `ALL /netease/<api-path>` | Proxy the request to the Netease Cloud Music API on port `3000`. |
| `GET /login/cellphone` | Forward a cellphone login request to the API service. |
| `GET /captcha/sent` | Request a login verification code. |
| `POST /netease-cookie/import` | Import and validate a Netease session cookie. |
| `GET /netease-cookie/status` and `GET /netease-cookie/clear` | Check whether a cookie is stored or clear it. |
| `GET /search?keywords=<query>` | Legacy search endpoint. |

The bridge also exposes permissive cross-origin access and does not authenticate its local control endpoints. Keep it on a trusted machine/network; do not expose port `3001` to the public internet. Treat account credentials and imported cookies as secrets.

Track playback availability depends on the Netease account's access rights and the upstream API/network response. A successful login does not guarantee that every track can be played.

Copyrights (c) 2026 ASTSIM