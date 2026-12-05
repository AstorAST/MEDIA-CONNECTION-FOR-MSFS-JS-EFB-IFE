# CEF WebSocket Bridge

[简体中文](#简体中文) | [日本語](#日本語) | [English](#english)

---

## 简体中文

此目录包含 CEF 浏览器的 WebSocket 桥接服务及配套 HTTP 代理。

- `ws-server.js` 将 CEF 截图推送给 EFB 客户端，并转发鼠标、键盘、页面导航和窗口尺寸输入。
- `proxy.js` 将 Chrome DevTools Protocol（CDP）请求转发给 CEF。
- 此目录不包含 `cef_binary/`，需要自行准备。
- Player 应用单独维护，不在此 CEF 目录中。

### 环境要求

- Windows
- Node.js 20 或更高版本
- 包含 `cefclient.exe` 的 CEF 构建版本
- 已在其配置地址运行的远程 Player 应用
- 仅在测试完整 EFB 集成时需要 Microsoft Flight Simulator

检查 Node.js 和 npm 版本：

```powershell
node --version
npm --version
```

### CEF 目录结构

将 CEF 二进制文件放入此目录：

```text
CEF WEBSOCKET/
├── Readme.md
├── package.json
├── proxy.js
├── ws-server.js
└── cef_binary/
    └── Release/
        └── cefclient.exe
```

如果缺少 `cefclient.exe` 或 `cef_binary/Release/`，桥接服务将无法工作。

### 安装依赖

在此目录打开命令提示符或 PowerShell，然后运行：

```powershell
npm install
```

### 启动 CEF

启用远程调试后启动 CEF：

```bat
cef_binary\Release\cefclient.exe ^
  --url=https://www.bing.com ^
  --remote-debugging-port=9222 ^
  --remote-allow-origins=* ^
  --no-sandbox
```

CEF 必须保持运行。如果需要实时截图，请勿将其最小化。

确认 CEF 已提供页面目标：

```text
http://localhost:9222/json/list
```

### 启动 WebSocket 桥接服务

在此目录运行：

```powershell
npm start
```

默认情况下，`ws-server.js` 监听端口 `2333`。

### 启动可选 HTTP 代理

HTTP 代理需要单独启动：

```powershell
node proxy.js
```

代理监听端口 `2335`，并将 CDP 请求转发到 CEF 的 `9222` 端口。

### 服务地址

| 服务 | 地址 |
| --- | --- |
| WebSocket 截图流 | `ws://localhost:2333/stream` |
| 健康检查 | `http://localhost:2333/api/health` |
| 页面导航 API | `POST http://localhost:2333/api/navigate` |
| CDP HTTP 代理 | `http://localhost:2335` |
| CEF CDP 端点 | `http://localhost:9222` |

### 环境变量

启动 `ws-server.js` 前可配置以下变量：

| 变量 | 默认值 | 用途 |
| --- | --- | --- |
| `CEF_DEBUG_PORT` | `9222` | CEF CDP 端口 |
| `EFB_BROWSER_PORT` | `2333` | WebSocket 桥接服务端口 |
| `EFB_BROWSER_HOME` | `https://www.bing.com` | 初始 URL |
| `EFB_BROWSER_FRAME_MS` | `16` | 截图间隔 |
| `EFB_BROWSER_JPEG_QUALITY` | `60` | JPEG 画质 |

PowerShell 示例：

```powershell
$env:CEF_DEBUG_PORT="9222"
$env:EFB_BROWSER_PORT="2333"
$env:EFB_BROWSER_HOME="https://www.bing.com"
$env:EFB_BROWSER_FRAME_MS="33"
$env:EFB_BROWSER_JPEG_QUALITY="70"
npm start
```

命令提示符示例：

```bat
set CEF_DEBUG_PORT=9222
set EFB_BROWSER_PORT=2333
set EFB_BROWSER_HOME=https://www.bing.com
set EFB_BROWSER_FRAME_MS=33
set EFB_BROWSER_JPEG_QUALITY=70
npm start
```

### 验证桥接服务

打开健康检查地址：

```text
http://localhost:2333/api/health
```

成功响应示例：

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

导航到其他页面：

```bat
curl -X POST http://localhost:2333/api/navigate ^
  -H "Content-Type: application/json" ^
  -d "{\"url\":\"https://www.google.com\"}"
```

### Player 集成

此目录不包含 Player 应用。请按照 Player 自身的说明单独启动和配置。

集成两个部分时：

1. 按照 Player 自身的说明启动 Player。
2. 启动 CEF，并在端口 `9222` 上启用 CDP。
3. 启动 `ws-server.js`。
4. 将 CEF/EFB 客户端配置为连接 `ws://localhost:2333/stream`。

除非部署布局明确要求，否则不要将 Player 文件复制到此目录。

### 故障排查

#### CEF 未连接

请检查：

1. CEF 仍在运行。
2. CEF 使用了 `--remote-debugging-port=9222` 启动。
3. 可以访问 `http://localhost:9222/json/list`。
4. `CEF_DEBUG_PORT` 与 CEF 调试端口一致。

#### 找不到 `cef_binary` 或 `cefclient.exe`

确认目录结构如下：

```text
CEF WEBSOCKET/
└── cef_binary/
    └── Release/
        └── cefclient.exe
```

#### 端口 `2333` 已被占用

启动服务前设置其他浏览器端口：

```bat
set EFB_BROWSER_PORT=2340
npm start
```

请将所有 WebSocket 和 HTTP 客户端地址中的端口更新为 `2340`。

#### 端口 `2335` 已被占用

停止占用端口 `2335` 的进程，或在 `proxy.js` 中将代理配置为其他可用端口后再启动。

#### 端口 `9222` 已被占用

选择一个 CEF 调试端口，并更新相关设置：

```bat
cef_binary\Release\cefclient.exe --remote-debugging-port=9230
set CEF_DEBUG_PORT=9230
npm start
```

#### 截图没有更新

- 不要将 CEF 最小化。
- 确认至少有一个客户端已连接到 `/stream`。
- 打开 `/api/health`，确认 `connected` 为 `true`。
- 检查 CEF CDP 页面列表。
- 如果 CDP 连接仍然中断，请重启 CEF 和 `ws-server.js`。

---

## 日本語

このディレクトリには、CEF ブラウザー用の WebSocket ブリッジと HTTP プロキシが含まれています。

- `ws-server.js` は CEF のスクリーンショットを EFB クライアントに配信し、マウス、キーボード、ページ遷移、ウィンドウサイズの入力を転送します。
- `proxy.js` は Chrome DevTools Protocol（CDP）のリクエストを CEF に転送します。
- `cef_binary/` はこのディレクトリに含まれていないため、別途用意してください。
- Player アプリケーションは別途管理されており、この CEF ディレクトリには含まれていません。

### 必要環境

- Windows
- Node.js 20 以降
- `cefclient.exe` を含む CEF ビルド
- 設定済みのアドレスで起動しているリモート Player アプリケーション
- 完全な EFB 統合をテストする場合のみ Microsoft Flight Simulator

Node.js と npm のバージョンを確認します。

```powershell
node --version
npm --version
```

### CEF のディレクトリ構成

CEF バイナリをこのディレクトリに配置してください。

```text
CEF WEBSOCKET/
├── Readme.md
├── package.json
├── proxy.js
├── ws-server.js
└── cef_binary/
    └── Release/
        └── cefclient.exe
```

`cefclient.exe` または `cef_binary/Release/` がない場合、ブリッジは動作しません。

### 依存関係のインストール

このディレクトリでコマンドプロンプトまたは PowerShell を開き、次のコマンドを実行します。

```powershell
npm install
```

### CEF の起動

リモートデバッグを有効にして CEF を起動します。

```bat
cef_binary\Release\cefclient.exe ^
  --url=https://www.bing.com ^
  --remote-debugging-port=9222 ^
  --remote-allow-origins=* ^
  --no-sandbox
```

CEF は起動したままにしてください。ライブスクリーンショットが必要な場合は、最小化しないでください。

CEF のページターゲットを確認します。

```text
http://localhost:9222/json/list
```

### WebSocket ブリッジの起動

このディレクトリで次のコマンドを実行します。

```powershell
npm start
```

既定では `ws-server.js` がポート `2333` で待ち受けます。

### オプションの HTTP プロキシの起動

HTTP プロキシは別途起動します。

```powershell
node proxy.js
```

プロキシはポート `2335` で待ち受け、CDP リクエストを CEF のポート `9222` に転送します。

### サービスアドレス

| サービス | アドレス |
| --- | --- |
| WebSocket ストリーム | `ws://localhost:2333/stream` |
| ヘルスチェック | `http://localhost:2333/api/health` |
| ページ遷移 API | `POST http://localhost:2333/api/navigate` |
| CDP HTTP プロキシ | `http://localhost:2335` |
| CEF CDP エンドポイント | `http://localhost:9222` |

### 環境変数

`ws-server.js` の起動前に、次の変数を設定できます。

| 変数 | 既定値 | 用途 |
| --- | --- | --- |
| `CEF_DEBUG_PORT` | `9222` | CEF CDP ポート |
| `EFB_BROWSER_PORT` | `2333` | WebSocket ブリッジのポート |
| `EFB_BROWSER_HOME` | `https://www.bing.com` | 初期 URL |
| `EFB_BROWSER_FRAME_MS` | `16` | スクリーンショット間隔 |
| `EFB_BROWSER_JPEG_QUALITY` | `60` | JPEG 品質 |

PowerShell の例：

```powershell
$env:CEF_DEBUG_PORT="9222"
$env:EFB_BROWSER_PORT="2333"
$env:EFB_BROWSER_HOME="https://www.bing.com"
$env:EFB_BROWSER_FRAME_MS="33"
$env:EFB_BROWSER_JPEG_QUALITY="70"
npm start
```

コマンドプロンプトの例：

```bat
set CEF_DEBUG_PORT=9222
set EFB_BROWSER_PORT=2333
set EFB_BROWSER_HOME=https://www.bing.com
set EFB_BROWSER_FRAME_MS=33
set EFB_BROWSER_JPEG_QUALITY=70
npm start
```

### ブリッジの動作確認

ヘルスチェック URL を開きます。

```text
http://localhost:2333/api/health
```

成功時のレスポンス例：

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

別のページへ移動します。

```bat
curl -X POST http://localhost:2333/api/navigate ^
  -H "Content-Type: application/json" ^
  -d "{\"url\":\"https://www.google.com\"}"
```

### Player との統合

Player アプリケーションはこのディレクトリに含まれていません。Player 独自の手順に従って、別途起動・設定してください。

両方を統合する場合：

1. Player 独自の手順に従って Player を起動します。
2. CDP をポート `9222` で有効にして CEF を起動します。
3. `ws-server.js` を起動します。
4. CEF/EFB クライアントの接続先を `ws://localhost:2333/stream` に設定します。

別のデプロイ構成で明示的に必要な場合を除き、Player のファイルをこのディレクトリにコピーしないでください。

### トラブルシューティング

#### CEF に接続できない

次の点を確認してください。

1. CEF が起動している。
2. CEF を `--remote-debugging-port=9222` を指定して起動した。
3. `http://localhost:9222/json/list` にアクセスできる。
4. `CEF_DEBUG_PORT` が CEF のデバッグポートと一致している。

#### `cef_binary` または `cefclient.exe` が見つからない

次の構成になっていることを確認してください。

```text
CEF WEBSOCKET/
└── cef_binary/
    └── Release/
        └── cefclient.exe
```

#### ポート `2333` が使用中

サーバー起動前に別のブラウザーポートを設定します。

```bat
set EFB_BROWSER_PORT=2340
npm start
```

すべての WebSocket および HTTP クライアントアドレスのポートを `2340` に変更してください。

#### ポート `2335` が使用中

ポート `2335` を使用しているプロセスを停止するか、`proxy.js` のプロキシポートを空いているポートに変更して起動してください。

#### ポート `9222` が使用中

CEF のデバッグポートを決め、関連する設定を更新します。

```bat
cef_binary\Release\cefclient.exe --remote-debugging-port=9230
set CEF_DEBUG_PORT=9230
npm start
```

#### フレームが更新されない

- CEF を最小化しないでください。
- `/stream` に少なくとも 1 つのクライアントが接続されていることを確認してください。
- `/api/health` を開き、`connected` が `true` であることを確認してください。
- CEF CDP のページ一覧を確認してください。
- CDP 接続が復旧しない場合は、CEF と `ws-server.js` を再起動してください。

---

## English

This directory contains the CEF browser WebSocket bridge and its supporting HTTP proxy.

- `ws-server.js` streams CEF screenshots to EFB clients and forwards mouse, keyboard, navigation, and resize input.
- `proxy.js` forwards Chrome DevTools Protocol (CDP) requests to CEF.
- `cef_binary/` is not included in this directory and must be supplied separately.
- The Player application is maintained separately and is not located in this CEF directory.

### Requirements

- Windows
- Node.js 20 or later
- A CEF build that includes `cefclient.exe`
- The remote Player application running at its configured address
- Microsoft Flight Simulator, only when testing the complete EFB integration

Check the Node.js and npm versions:

```powershell
node --version
npm --version
```

### Required CEF Layout

Place the CEF binaries in this directory:

```text
CEF WEBSOCKET/
├── Readme.md
├── package.json
├── proxy.js
├── ws-server.js
└── cef_binary/
    └── Release/
        └── cefclient.exe
```

The bridge will not work if `cefclient.exe` or `cef_binary/Release/` is missing.

### Install Dependencies

Open Command Prompt or PowerShell in this directory, then run:

```powershell
npm install
```

### Start CEF

Start CEF with remote debugging enabled:

```bat
cef_binary\Release\cefclient.exe ^
  --url=https://www.bing.com ^
  --remote-debugging-port=9222 ^
  --remote-allow-origins=* ^
  --no-sandbox
```

Keep CEF running. Do not minimize it if live screenshots are required.

Confirm that CEF exposes a page target:

```text
http://localhost:9222/json/list
```

### Start the WebSocket Bridge

Run this command in the directory:

```powershell
npm start
```

By default, `ws-server.js` listens on port `2333`.

### Start the Optional HTTP Proxy

Start the HTTP proxy separately:

```powershell
node proxy.js
```

It listens on port `2335` and forwards CDP requests to CEF on port `9222`.

### Service Addresses

| Service | Address |
| --- | --- |
| WebSocket stream | `ws://localhost:2333/stream` |
| Health check | `http://localhost:2333/api/health` |
| Navigation API | `POST http://localhost:2333/api/navigate` |
| CDP HTTP proxy | `http://localhost:2335` |
| CEF CDP endpoint | `http://localhost:9222` |

### Environment Variables

Configure these variables before starting `ws-server.js`:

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

### Verify the Bridge

Open the health check URL:

```text
http://localhost:2333/api/health
```

Example successful response:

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

### Player Integration

The Player application is not included in this directory. Start and configure it separately using its own instructions.

To integrate both components:

1. Start the Player using its own instructions.
2. Start CEF with CDP enabled on port `9222`.
3. Start `ws-server.js`.
4. Configure the CEF/EFB client to connect to `ws://localhost:2333/stream`.

Do not copy Player files into this directory unless they are intentionally part of a separate deployment layout.

### Troubleshooting

#### CEF is not connected

Check the following:

1. CEF is still running.
2. CEF was started with `--remote-debugging-port=9222`.
3. `http://localhost:9222/json/list` is accessible.
4. `CEF_DEBUG_PORT` matches the CEF debugging port.

#### `cef_binary` or `cefclient.exe` is missing

Confirm that this layout exists:

```text
CEF WEBSOCKET/
└── cef_binary/
    └── Release/
        └── cefclient.exe
```

#### Port `2333` is already in use

Set a different browser port before starting the server:

```bat
set EFB_BROWSER_PORT=2340
npm start
```

Update all WebSocket and HTTP client addresses to use port `2340`.

#### Port `2335` is already in use

Stop the process using port `2335`, or configure the proxy to use an available port in `proxy.js` before starting it.

#### Port `9222` is already in use

Choose a CEF debugging port and update the related settings:

```bat
cef_binary\Release\cefclient.exe --remote-debugging-port=9230
set CEF_DEBUG_PORT=9230
npm start
```

#### Frames are not updating

- Do not minimize CEF.
- Confirm that at least one client is connected to `/stream`.
- Open `/api/health` and verify that `connected` is `true`.
- Check the CEF CDP page list.
- Restart CEF and `ws-server.js` if the CDP connection remains lost.

---

Copyright © 2026 ASTteam
