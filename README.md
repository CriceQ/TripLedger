# 拾旅 · TripLedger

轻量旅行记账 App（PWA + Android Capacitor）。支持多人共享账本、行程足迹、邀请码协作，以及 OTA 热更新。

> Repository: [CriceQ/TripLedger](https://github.com/CriceQ/TripLedger)

## Features

- **记账**：金额 / 分类 / 日期时间 / 支付方式 / 行程绑定
- **足迹**：按行程浏览账单，支持导出 Excel
- **账本**：多账本切换、邀请码加入（60 秒有效）、成员管理、群主转让 / 移出
- **安全**：至少保留一个自建账本；共享账本禁止批量删除；长按多选仅可删私人账本
- **客户端**：React 19 + Vite + Tailwind；Android 经 Capacitor；Capgo / HTTP OTA

## Tech stack

| Layer | Choice |
|-------|--------|
| UI | React 19, TypeScript, Tailwind CSS 4 |
| App shell | Capacitor 8 (Android) |
| Backend | [PocketBase](https://pocketbase.io/) |
| OTA | `@capgo/capacitor-updater` |
| Spreadsheet | `xlsx` |

## Quick start

### 1. Install

```bash
npm install
cp .env.example .env
```

Edit `.env` (build-time fallback only — open-source APK users must configure their own URL in the app):

```bash
VITE_POCKETBASE_URL=http://127.0.0.1:8090
```

### 2. Run web

```bash
npm run dev
```

### 3. Build

```bash
npm run build
npm run preview
```

### 4. Android (optional)

```bash
npx cap sync android
npx cap open android
```

## Deploy PocketBase with Docker

拾旅不绑定任何公共后端。下载 APK 后，首次打开会要求填写**你自己的** PocketBase 地址。

### 一键启动（推荐小白）

服务器已安装 [Docker](https://docs.docker.com/get-docker/) 时，在空目录执行：

```bash
mkdir -p pb_data && docker run -d \
  --name tripledger-pb \
  --restart unless-stopped \
  -p 8090:8090 \
  -v "$PWD/pb_data:/pb_data" \
  ghcr.io/muchobien/pocketbase:latest
```

然后：

1. 浏览器打开 `http://服务器公网IP:8090/_/` 创建管理员账号
2. 按本仓库 `scripts/` 说明导入集合 / 规则（或自行建表）
3. 在 App「配置服务器地址」填入：`http://服务器公网IP:8090`（若挂了反代路径，带上路径，如 `https://example.com/pb`）

云厂商安全组 / 防火墙需放行 **8090**（或你反代的 80/443）。

### 不用 Docker

从 [PocketBase 官网](https://pocketbase.io/docs/) 下载对应系统二进制，解压后运行 `./pocketbase serve --http=0.0.0.0:8090`。

生产环境建议再套 Nginx / Caddy 做 HTTPS，参见 [Going to production](https://pocketbase.io/docs/going-to-production/)。

## Environment

| Variable | Description |
|----------|-------------|
| `VITE_POCKETBASE_URL` | Build-time fallback only. Release APKs should keep `127.0.0.1:8090`; real URL is set in-app via `localStorage.custom_pb_url`. |

**Do not commit `.env`.** Only `.env.example` is tracked.

**Release note:** Before packaging a public APK, ensure `.env` does **not** point at a private developer host. The app blocks known private hosts and forces first-run server setup when no custom URL is saved.

Admin / schema scripts under `scripts/` need:

```bash
export PB_URL=http://127.0.0.1:8090
export ADMIN_EMAIL=admin@example.com
export ADMIN_PASSWORD=***
```

See [scripts/README.md](./scripts/README.md).

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck + production build |
| `npm run preview` | Preview `dist/` |
| `npm run lint` | Oxlint |
| `npm run icons` | Regenerate icons from `public/icon.svg` |
| `npm run ota -- x.y.z` | Build and publish OTA bundle (needs deploy host access) |

## Project layout

```
src/
  api/          PocketBase clients (spaces, expenses, trips)
  components/   UI (Ledger, forms, toasts, …)
  hooks/        Current space, long-press, select gate
  …
android/        Capacitor Android project
scripts/        Icons, OTA, PocketBase maintenance
public/         Static assets / PWA icons
```

## Security notes for contributors

- Never commit `.env`, keystores, `local.properties`, or APKs
- Never hardcode admin passwords in scripts — use environment variables
- Invite codes expire in **60 seconds** and are bound to `space_members.invite_expires`

## License

Private / personal project unless otherwise stated by the repository owner.
