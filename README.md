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

## 两种产物

| 产物 | 给谁用 | 怎么拿 |
|------|--------|--------|
| **独立客户端 (APK)** | 手机用户 | GitHub [Releases](https://github.com/CriceQ/TripLedger/releases) 下载 `TripLedger-*-android.apk` |
| **一键私有云服务端 (Docker)** | 有一台服务器的人 | 同页下载 `TripLedger-*-server-docker.zip` |

拾旅**不绑定**任何公共后端。APK 首次启动会强制配置你自己的服务器地址（可手动输入或扫码）。

## Deploy PocketBase with Docker

<a id="deploy-pocketbase-with-docker"></a>

**解压服务端包后，在服务器上执行 `docker compose up -d --build`，即可拥有你自己的拾旅服务端和网页版。**

Release 里的 `*-server-docker.zip` 已包含：预构建网页 `dist/`、`Dockerfile`、`docker-compose.yml`、PocketBase linux_amd64 二进制。镜像构建**不再依赖 npm**（适合国内服务器）。

### 一键启动（推荐：用 Release 包）

```bash
unzip TripLedger-*-server-docker.zip -d tripledger-server
cd tripledger-server
docker compose up -d --build
```

然后：

1. 浏览器打开 `http://服务器IP:8090/_/` 创建 PocketBase 管理员
2. 按仓库 [scripts/README.md](./scripts/README.md) 导入集合 / 规则（首次必要）
3. 网页版：`http://服务器IP:8090/`（与 API 同源，无需再配地址）
4. 手机 App：打开 `http://服务器IP:8090/connect.html`，用 App 内「扫码配置」扫描二维码

数据目录挂载在 `./pb_data`。云厂商安全组请放行 **8090**（或你反代的 80/443）。

从源码构建时：先在本机 `npm run build`，再把 [PocketBase linux_amd64 zip](https://github.com/pocketbase/pocketbase/releases) 重命名为 `pocketbase_linux_amd64.zip` 放到仓库根目录，然后 `docker compose up -d --build`。

常用命令：

```bash
docker compose logs -f
docker compose down
docker compose up -d --build
```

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
