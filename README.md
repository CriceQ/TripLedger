# 拾旅 · TripLedger

> 一款支持自托管（Self-hosted）、日系极简风的旅行记账应用。  
> A self-hosted, Japanese-minimal travel ledger for couples, friends, and families.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Version](https://img.shields.io/badge/version-1.5.1-informational)](https://gitee.com/PencilSilent/trip-ledger/releases)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![PocketBase](https://img.shields.io/badge/Backend-PocketBase-000?logo=pocketbase)](https://pocketbase.io/)
[![Capacitor](https://img.shields.io/badge/App-Capacitor-119EFF?logo=capacitor&logoColor=white)](https://capacitorjs.com/)

**拾旅不绑定任何公共后端。** 数据完全落在你自己的服务器上——隐私、可控、可长期陪伴每一次出行。

**TripLedger never ships a shared public cloud.** Your data stays on your own PocketBase instance.

---

## Features · 核心特性

- **多账本** — 私人账本与共享账本并存，一键切换；邀请码 / 链接 / 二维码加入，群主可转让 / 移出成员
- **实时同步** — 情侣 / 家庭共享同一本账，账单与行程实时推送
- **实景明信片足迹** — 行程封面按城市生成明信片式卡片；预算进度环、长按操作菜单（编辑 / 分享海报 / 导出 / 删除）
- **行程预算与汇率** — 可设行程预算与全局 / 行程汇率；记账按基准币换算展示
- **双排序** — 账单明细与城市封面支持按「消费时间 / 记录时间」切换
- **极简记账** — 金额、分类、币种、时间、地点、支付方式、行程绑定；左滑删除、长按多选
- **行程结算** — 自动汇总各人垫付，给出最小转账方案，一键复制分享
- **导入导出** — 支持 Excel / CSV 模板导入与导出，搬家或备份更轻松
- **原生体验** — Capacitor Android 壳 + 物理返回键拦截 + 全量 APK 更新（系统下载管理器）
- **真正的私有云** — Docker 一键部署 PocketBase；App 内可扫码 / 手动配置服务器地址

---

## Screenshots · 界面预览

| 记一笔 | 足迹 | 账本 | 设置 |
|:---:|:---:|:---:|:---:|
| ![记账页](screenshots/entry.jpg) | ![足迹页](screenshots/footprint.jpg) | ![账本页](screenshots/ledger.jpg) | ![设置页](screenshots/settings.jpg) |

---

## Quick Start · 快速开始

拾旅提供两种产物：

| 产物 | 给谁用 | 怎么拿 |
|------|--------|--------|
| **独立客户端 (APK)** | 手机用户 | [Gitee Releases](https://gitee.com/PencilSilent/trip-ledger/releases) 或 [GitHub Releases](https://github.com/CriceQ/TripLedger/releases) 下载 `TripLedger-*-android.apk` |
| **一键私有云 (Docker)** | 有一台服务器的人 | 标准路径 `/opt/TripLedger` + `docker compose -f docker-compose.prod.yml up -d --build` |

### 1. 服务端 · Deploy PocketBase（推荐 Docker）

**标准安装路径：`/opt/TripLedger`**（代码 + 数据都在这）。完整说明见 [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)。

```bash
# 1. 创建标准目录并拉取代码
mkdir -p /opt/TripLedger/pb_data
cd /opt/TripLedger
git clone https://gitee.com/PencilSilent/trip-ledger.git .

# 2. 构建并一键启动
docker compose -f docker-compose.prod.yml up -d --build

# 3. 首次：打开 http://服务器IP:8090/_/ 创建管理员，再执行
#    PB_URL=http://127.0.0.1:8090 ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/setup-pb.cjs
```

- 网页版：`http://服务器IP:8090/`  
- App 扫码：`http://服务器IP:8090/connect.html`  
- 升级：`cd /opt/TripLedger && git pull && docker compose -f docker-compose.prod.yml up -d --build`（`pb_data` 保留不丢库；`pb_migrations` 随镜像自动应用）

> 云厂商安全组请放行 **8090**。构建需能访问 npm / PocketBase 下载（或放入 `offline/pocketbase_linux_amd64.zip`）。建议内存 ≥ 2GB。

### 2. 客户端 · Download the App

1. 前往 [Gitee Releases](https://gitee.com/PencilSilent/trip-ledger/releases)（或 GitHub）下载最新 `TripLedger-*-android.apk`
2. 安装后首次启动会要求配置服务器地址（手动输入或扫码）
3. 注册账号并完成邮箱验证后即可使用

---

## Development · 本地开发

### 环境要求

- Node.js 20+（推荐 22）
- 可选：本机或 Docker 中的 PocketBase（默认 `http://127.0.0.1:8090`）
- Android 打包：见 `docs/DEVELOPMENT.md`（使用 `android/gradle.properties` 中的 JDK / SDK 绝对路径）

### 安装与启动

```bash
npm install
cp .env.example .env
npm run dev
```

### 环境变量

编辑 `.env`（**仅构建期回退地址**；开源 Release APK 请勿写死私人服务器）：

```bash
# 本地开发默认指向本机 PocketBase
VITE_POCKETBASE_URL=http://127.0.0.1:8090

# 可选：覆盖全量更新清单地址（默认读 {PocketBase}/version.json，再回退 GitHub Releases）
# VITE_UPDATE_MANIFEST_URL=https://example.com/version.json
```

| 变量 | 说明 |
|------|------|
| `VITE_POCKETBASE_URL` | 构建期 fallback。正式 APK 应保持本机占位；真实地址由 App 内 `localStorage.custom_pb_url` 决定 |
| `VITE_UPDATE_MANIFEST_URL` | 可选。全量更新清单 URL |

**请勿提交 `.env`。** 仓库只跟踪 `.env.example`。

### 常用脚本

| 命令 | 说明 |
|------|------|
| `npm run dev` | Vite 开发服务器 |
| `npm run build` | 类型检查 + 生产构建 |
| `npm run preview` | 预览 `dist/` |
| `npm run lint` | Oxlint |
| `npm run build:android:debug` | 打测试包「拾旅 Dev」 |
| `npm run build:android:release` | 打正式包（不上传） |
| `npm run release` | 正式发版：升版本 → 打包 → 推送 → Gitee Release（**仅人工确认后执行**） |
| `npx cap sync android` | 同步 Web 资源到 Android 工程 |

### 项目结构

```
src/
├── api/                 # PocketBase 请求（spaces / expenses / trips …）
├── pages/               # 页面：Login · Ledger · Settings · TripDetail …
├── components/
│   ├── layout/          # BottomNav · MainShell · 顶栏 …
│   ├── ui/              # 纯 UI：CenterModal · Toast · DatePicker · ActionSheet …
│   └── business/
│       ├── trip/        # 行程封面卡与菜单
│       ├── expense/     # 账单列表 / 表单
│       ├── ledger/      # 账本相关弹窗
│       ├── settings/    # 设置分区卡片
│       ├── summary/     # 汇总图与预算条
│       ├── shared/      # 结算 / 分享预览等通用业务组件
│       ├── system/      # 服务器配置 / 更新弹窗
│       └── auth/        # 登录注册面板
├── hooks/               # 导航、账单、行程、账本、更新流 …
├── utils/               # 纯函数（fx · settlement · tripCover · io/excel …）
├── lib/                 # storage · appUpdate · 分享截图等
├── config/              # theme 等配置
├── types/               # 领域类型
└── App.tsx              # 登录门闸 + Context + 组装壳
```

架构约束见根目录 `.cursorrules`（组件 / Hook 硬上限 200 行、职责分层、发版隔离等）。

---

## App Updates & Private Cloud · 更新机制与私有云

### 全量 APK 更新（非 Web OTA）

原生插件 / 权限变更无法靠热更新覆盖，因此客户端采用 **全量 APK 更新**：

1. 设置页点击「检查更新」
2. 依次请求 `{PocketBase}/version.json`（可由 `VITE_UPDATE_MANIFEST_URL` 覆盖），失败则回退 GitHub Releases API
3. 若远端 `version` > 当前 App 版本，弹出确认
4. Android：交给**系统下载管理器**下载安装包（切后台不断流），通知栏完成后安装
5. iOS：跳转 `version.json` 中的 `iosUrl`（如有）

正式发版请使用 `npm run release`（需先确认 Patch / Minor / Major），脚本会更新 `public/version.json` 并同步到更新服务器。

### 在 App 内配置自己的服务器

拾旅**不绑定**任何公共后端：

- 首次启动若未保存自定义地址，会强制进入服务器配置
- 支持手动输入，例如：`http://192.168.1.8:8090` 或你的域名
- 也可打开服务端 `connect.html`，用 App 内扫码一键写入
- 地址保存在本地，随时可在设置中修改

---

## Tech Stack · 技术栈

| Layer | Choice |
|-------|--------|
| UI | React 19 · TypeScript · Tailwind CSS 4 · Vite |
| App | Capacitor 8（Android） |
| Backend | [PocketBase](https://pocketbase.io/) |
| Update | `@capacitor/app` + `@capacitor/browser` + 系统下载管理器 |
| Spreadsheet | `@e965/xlsx` |

---

## License

本项目采用 [MIT License](./LICENSE) 开源。

```
MIT © 2026 CriceQ
```

欢迎 Star、Issue 与 PR。祝每一次旅途账目清晰、回忆完整。  
If TripLedger helps your travels, a star means a lot — thank you.
