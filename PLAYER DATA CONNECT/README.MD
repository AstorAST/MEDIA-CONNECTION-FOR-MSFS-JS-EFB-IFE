# Player Component

[简体中文](#简体中文) | [日本語](#日本語) | [English](#english)

---

## 简体中文

此组件为 EFB 提供本地音乐播放桥接服务。它将音乐服务请求转发到网易云音乐 API，并控制 Windows 计算机上的音乐播放。

### 重要说明

`player.js` 使用 **api-enhanced-main（网易云音乐）** 处理音乐服务逻辑。修改或排查上游 API 集成时，请参阅该项目。

### 环境要求

- Windows，并提供 Windows Media Player 组件（播放使用 `WMPlayer.OCX` 和 `cscript`）。
- Node.js。
- Node.js 包：`express` 和 `axios`。
- 网易云音乐 API 服务运行在 `http://localhost:3000`。

### 启动

在此目录运行：

```powershell
node player.js
```

桥接服务监听端口 `3001`。Feature Launcher 启动 EFB 服务时会自动启动 `player.js`。

### API 端点

播放控制和状态端点的基础地址为 `http://localhost:3001`：

| 端点 | 用途 |
| --- | --- |
| `GET /play?id=<songId>&name=<name>` | 播放歌曲。可选参数 `duration`（秒）或 `dt`（毫秒）。 |
| `GET /pause` | 暂停播放。 |
| `GET /resume` | 继续播放当前歌曲。 |
| `GET /seek?position=<seconds>` | 跳转到歌曲中的指定位置（秒）。 |
| `GET /volume?value=<0-1>` | 设置播放音量。 |
| `GET /stop` | 停止播放。 |
| `GET /next` 和 `GET /previous` | 播放桥接队列中的下一首或上一首歌曲。 |
| `POST /queue` | 更新队列；JSON 请求体包含 `playlist` 和 `currentIndex`。 |
| `GET /status` 和 `GET /bridge/status` | 获取播放和桥接服务状态。 |
| `ALL /netease/<api-path>` | 将请求代理到端口 `3000` 上的网易云音乐 API。 |
| `GET /login/cellphone` | 转发手机号登录请求到 API 服务。 |
| `GET /captcha/sent` | 请求登录验证码。 |
| `POST /netease-cookie/import` | 导入并验证网易云音乐会话 Cookie。 |
| `GET /netease-cookie/status` 和 `GET /netease-cookie/clear` | 查看是否已保存 Cookie，或清除 Cookie。 |
| `GET /search?keywords=<query>` | 旧版搜索端点。 |

### 安全提示

此桥接服务允许跨域访问，且本地控制端点不进行身份验证。请仅在可信计算机或网络上运行；不要将端口 `3001` 暴露到公共互联网。账号凭据和导入的 Cookie 都是敏感信息，请妥善保管，勿放入公开日志、链接或仓库。

歌曲是否可播放取决于网易云音乐账号的访问权限，以及上游 API 和网络响应。登录成功并不保证所有歌曲都能播放。

---

## 日本語

このコンポーネントは、EFB で使用するローカル音楽再生ブリッジを提供します。音楽サービスへのリクエストを NetEase Cloud Music API に転送し、Windows コンピューター上の再生を制御します。

### 重要事項

`player.js` は音楽サービスの処理に **api-enhanced-main（NetEase Cloud Music）** を使用します。上流 API 連携を変更またはトラブルシューティングする場合は、そのプロジェクトを参照してください。

### 必要環境

- Windows。Windows Media Player コンポーネントが必要です（再生には `WMPlayer.OCX` と `cscript` を使用）。
- Node.js。
- Node.js パッケージ：`express` および `axios`。
- `http://localhost:3000` で稼働している NetEase Cloud Music API サービス。

### 起動方法

このディレクトリで次のコマンドを実行します。

```powershell
node player.js
```

ブリッジはポート `3001` で待ち受けます。Feature Launcher は EFB サービスの起動時に `player.js` を自動的に起動します。

### API エンドポイント

再生制御および状態確認のベース URL は `http://localhost:3001` です。

| エンドポイント | 用途 |
| --- | --- |
| `GET /play?id=<songId>&name=<name>` | 曲を再生します。任意パラメーター `duration`（秒）または `dt`（ミリ秒）を指定できます。 |
| `GET /pause` | 再生を一時停止します。 |
| `GET /resume` | 現在の曲の再生を再開します。 |
| `GET /seek?position=<seconds>` | 曲の指定位置（秒）へ移動します。 |
| `GET /volume?value=<0-1>` | 再生音量を設定します。 |
| `GET /stop` | 再生を停止します。 |
| `GET /next` および `GET /previous` | ブリッジのキューで次または前の曲を再生します。 |
| `POST /queue` | キューを更新します。JSON ボディに `playlist` と `currentIndex` を含めます。 |
| `GET /status` および `GET /bridge/status` | 再生状態とブリッジの状態を取得します。 |
| `ALL /netease/<api-path>` | リクエストをポート `3000` の NetEase Cloud Music API に転送します。 |
| `GET /login/cellphone` | 電話番号によるログインリクエストを API サービスに転送します。 |
| `GET /captcha/sent` | ログイン認証コードをリクエストします。 |
| `POST /netease-cookie/import` | NetEase Cloud Music のセッション Cookie をインポートして検証します。 |
| `GET /netease-cookie/status` および `GET /netease-cookie/clear` | Cookie の保存状態を確認するか、Cookie を削除します。 |
| `GET /search?keywords=<query>` | 旧バージョンの検索エンドポイントです。 |

### セキュリティに関する注意

このブリッジはすべてのオリジンからのアクセスを許可し、ローカル制御エンドポイントの認証も行いません。信頼できるコンピューターまたはネットワーク上でのみ実行し、ポート `3001` をパブリックインターネットに公開しないでください。アカウント認証情報とインポートした Cookie は機密情報です。公開ログ、URL、リポジトリに含めないでください。

曲を再生できるかどうかは、NetEase アカウントの利用権限、および上流 API とネットワークの応答によって異なります。ログインに成功しても、すべての曲を再生できるとは限りません。

---

## English

This component provides the local music playback bridge used by the EFB. It forwards music-service requests to the NetEase Cloud Music API and controls playback on the Windows computer.

### Important Note

`player.js` uses **api-enhanced-main (NetEase Cloud Music)** for music-service logic. Refer to that project when modifying or troubleshooting the upstream API integration.

### Requirements

- Windows with Windows Media Player components available (`WMPlayer.OCX` and `cscript` are used for playback).
- Node.js.
- The Node.js packages `express` and `axios`.
- The NetEase Cloud Music API service running at `http://localhost:3000`.

### Start

Run this command from the directory:

```powershell
node player.js
```

The bridge listens on port `3001`. The Feature Launcher starts `player.js` automatically when it starts the EFB services.

### Endpoints

Playback and status endpoints are served from `http://localhost:3001`:

| Endpoint | Purpose |
| --- | --- |
| `GET /play?id=<songId>&name=<name>` | Play a track. An optional `duration` (seconds) or `dt` (milliseconds) may be supplied. |
| `GET /pause` | Pause playback. |
| `GET /resume` | Resume the current track. |
| `GET /seek?position=<seconds>` | Seek to a position in the current track (seconds). |
| `GET /volume?value=<0-1>` | Set the playback volume. |
| `GET /stop` | Stop playback. |
| `GET /next` and `GET /previous` | Play the next or previous track in the bridge queue. |
| `POST /queue` | Update the queue with a JSON body containing `playlist` and `currentIndex`. |
| `GET /status` and `GET /bridge/status` | Read playback and bridge status. |
| `ALL /netease/<api-path>` | Proxy the request to the NetEase Cloud Music API on port `3000`. |
| `GET /login/cellphone` | Forward a cellphone login request to the API service. |
| `GET /captcha/sent` | Request a login verification code. |
| `POST /netease-cookie/import` | Import and validate a NetEase Cloud Music session cookie. |
| `GET /netease-cookie/status` and `GET /netease-cookie/clear` | Check whether a cookie is stored or clear it. |
| `GET /search?keywords=<query>` | Legacy search endpoint. |

### Security Notice

This bridge allows cross-origin access and does not authenticate its local control endpoints. Run it only on a trusted computer or network; do not expose port `3001` to the public internet. Treat account credentials and imported cookies as secrets. Do not include them in public logs, URLs, or repositories.

Track playback availability depends on the NetEase account's access rights and the upstream API/network response. A successful login does not guarantee that every track can be played.

---

Copyright © 2026 ASTSIM
