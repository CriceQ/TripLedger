# 拾旅 · TripLedger

轻量旅行记账 App（PWA + Android Capacitor）。支持多人共享账本、行程足迹、邀请码协作，以及 App 内全量 APK 更新。

> Repository: [CriceQ/TripLedger](https://github.com/CriceQ/TripLedger)

## Features

- **记账**：金额 / 分类 / 日期时间 / 支付方式 / 行程绑定
- **足迹**：按行程浏览账单，支持导出 Excel
- **账本**：多账本切换、邀请码加入（60 秒有效）、成员管理、群主转让 / 移出
- **安全**：至少保留一个自建账本；共享账本禁止批量删除；长按多选仅可删私人账本
- **客户端**：React 19 + Vite + Tailwind；Android 经 Capacitor；全量 APK 更新（非 OTA 热更新）

## Tech stack

| Layer | Choice |
|-------|--------|
| UI | React 19, TypeScript, Tailwind CSS 4 |
| App shell | Capacitor 8 (Android) |
| Backend | [PocketBase](https://pocketbase.io/) |
| App update | `@capacitor/app` + `@capacitor/filesystem` + 系统安装器 |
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
| **一键私有云服务端 (Docker)** | 有一台服务器的人 | 拉取本仓库后 `docker compose up -d --build`，或使用 Release 中的 server 包 |

拾旅**不绑定**任何公共后端。APK 首次启动会强制配置你自己的服务器地址（可手动输入或扫码）。

## App 全量更新

原生插件 / 权限变更无法用 Web OTA 覆盖，因此客户端采用 **全量 APK 更新**：

1. 设置页点击「检查更新」
2. 依次请求 `{PocketBase}/version.json`（可由 `VITE_UPDATE_MANIFEST_URL` 覆盖），失败则回退 GitHub Releases API
3. 若远端 `version` > 当前 App 版本，弹出确认 Modal
4. Android：应用内下载 APK（进度条）→ FileProvider + 系统安装确认界面
5. iOS：跳转 App Store 链接（`version.json` 的 `iosUrl`）

`public/version.json` 会随前端构建进入 `dist` / PocketBase `pb_public`，发布新 APK 后请同步更新其中的 `version` 与 `apkUrl`。

## Deploy PocketBase with Docker

<a id="deploy-pocketbase-with-docker"></a>

**拉取最新代码（或最新镜像）后执行 `docker compose up -d --build`，即可完成服务端与网页端全量更新；`pb_data` 数据卷保留，原有数据库不会丢失。**

`Dockerfile` 为双阶段构建：Node 构建前端 `dist` → Alpine 下载 PocketBase 二进制 → 将 `dist` 复制到 `pb_public`，暴露 **8090**。

### 一键启动

```bash
git pull
docker compose up -d --build
```

然后：

1. 浏览器打开 `http://服务器IP:8090/_/` 创建 PocketBase 管理员
2. 按仓库 [scripts/README.md](./scripts/README.md) 导入集合 / 规则（首次必要）
3. 网页版：`http://服务器IP:8090/`（与 API 同源，无需再配地址）
4. 手机 App：打开 `http://服务器IP:8090/connect.html`，用 App 内「扫码配置」扫描二维码

数据目录挂载在 `./pb_data`（见 `docker-compose.yml`）。云厂商安全组请放行 **8090**（或你反代的 80/443）。

升级示意：

```bash
git pull                    # 或 docker pull 你的镜像
docker compose up -d --build
# ./pb_data 原样保留 → 用户 / 账单 / 文件不丢
# 镜像内新的 pb_public → 网页端一并更新
```

常用命令：

```bash
docker compose logs -f
docker compose down
docker compose up -d --build
```

> 国内服务器若拉取 GitHub 上的 PocketBase 二进制失败，可改用本地 `pocketbase_linux_amd64.zip` 离线构建（自行调整 Dockerfile `COPY`），或预先缓存该 zip。

## Environment

| Variable | Description |
|----------|-------------|
| `VITE_POCKETBASE_URL` | Build-time fallback only. Release APKs should keep `127.0.0.1:8090`; real URL is set in-app via `localStorage.custom_pb_url`. |
| `VITE_UPDATE_MANIFEST_URL` | Optional. Full-update manifest URL; default is `{PocketBase}/version.json`, then GitHub Releases. |

**Do not commit `.env`.** Only `.env.example` is tracked.

**Release note:** Before packaging a public APK, ensure `.env` does **not** point at a private developer host. The app forces first-run server setup when no custom URL is saved.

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

## Project layout

```
src/
  api/          PocketBase clients (spaces, expenses, trips)
  components/   UI (Ledger, forms, toasts, …)
  hooks/        Current space, long-press, select gate
  lib/          App update helpers, …
android/        Capacitor Android project
scripts/        Icons, PocketBase maintenance
public/         Static assets / PWA icons / version.json
```

## Security notes for contributors

- Never commit `.env`, keystores, `local.properties`, or APKs
- Prefer least-privilege PocketBase collection rules; review invite / member flows before production
- Keep `pb_data` backups outside the git tree
