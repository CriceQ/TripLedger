# 拾旅 · TripLedger

> 一款支持自托管（Self-hosted）、日系极简风的日常与旅行记账应用。  
> A self-hosted, Japanese-minimal daily & travel ledger for couples, friends, and families.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Version](https://img.shields.io/badge/version-2.1.1-informational)](https://gitee.com/PencilSilent/trip-ledger/releases)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![PocketBase](https://img.shields.io/badge/Backend-PocketBase-000?logo=pocketbase)](https://pocketbase.io/)
[![Capacitor](https://img.shields.io/badge/App-Capacitor-119EFF?logo=capacitor&logoColor=white)](https://capacitorjs.com/)

**拾旅不绑定任何公共后端。** 数据完全落在你自己的服务器上——隐私、可控、可长期陪伴每一次出行。

**TripLedger never ships a shared public cloud.** Your data stays on your own PocketBase instance.

---

## Features · 核心特性

- **日常 / 旅行双轨** — 账本正式分轨：旅行按城市建行程；日常按月份自动生成行程（尽量带定位城市，失败则静默降级）；分类、筛选与汇总各自适配场景
- **日常汇总洞察** — 构成图 / 按日柱图；热力图与服务端按日聚合；筛选默认当月，≤31 天可看「按日」
- **自绘金额键盘** — 短按退格、长按清空；记账更跟手
- **极速备份恢复** — 一键备份与恢复本地数据，搬家或换机更省心
- **多账本** — 私人账本与共享账本并存，一键切换；邀请码 / 链接 / 二维码加入，群主可转让 / 移出成员
- **实时同步** — 情侣 / 家庭共享同一本账，账单与行程实时推送
- **实景明信片足迹** — 行程封面按城市生成明信片式卡片；预算进度环、长按操作菜单（编辑 / 分享海报 / 导出 / 删除）
- **行程预算与汇率** — 可设行程预算与全局 / 行程汇率；记账按基准币换算展示
- **极简记账** — 金额、分类、币种、时间、地点、支付方式、行程绑定；左滑删除、长按多选；明细可长按复制为新账单
- **行程结算** — 自动汇总各人垫付，给出最小转账方案，一键复制分享
- **导入导出** — 支持 Excel / CSV 模板导入与导出，搬家或备份更轻松
- **原生体验** — Capacitor Android 壳 + 物理返回键拦截 + 全量 APK 更新（系统下载管理器）
- **真正的私有云** — Docker 一键部署 PocketBase；App 内可扫码 / 手动配置服务器地址

---

## Screenshots · 界面预览

| 记一笔 | 足迹（明信片） | 足迹（邮票） | 明细 | 账本 | 设置 |
|:---:|:---:|:---:|:---:|:---:|:---:|
| ![记账页](screenshots/entry.jpg) | ![足迹·明信片](screenshots/footprint.jpg) | ![足迹·邮票](screenshots/footprint-stamp.jpg) | ![明细页](screenshots/details.jpg) | ![账本页](screenshots/ledger.jpg) | ![设置页](screenshots/settings.jpg) |

---

## Quick Start · 快速开始

拾旅提供两种产物：

| 产物 | 给谁用 | 怎么拿 |
|------|--------|--------|
| **独立客户端 (APK)** | 手机用户 | [Gitee Releases](https://gitee.com/PencilSilent/trip-ledger/releases) 或 [GitHub Releases](https://github.com/CriceQ/TripLedger/releases) 下载 `TripLedger-*-android.apk` |
| **一键私有云 (Docker)** | 有一台服务器的人 | 阿里云 ACR 拉镜像，或离线 `TripLedger-Installer-*.zip` |

### 1. 服务端 · Docker

镜像仓库（阿里云 ACR 深圳）：

`crpi-pufgcnkw5cd3g9j0.cn-shenzhen.personal.cr.aliyuncs.com/circe/app`

每次正式发版会**同时推送**两个 Tag（历史版本 Tag 保留在仓库中，可供旧 APK 拉取）：

- `.../app:<版本号>`（如 `2.0.1`）
- `.../app:latest`

**开发者发版镜像（本机 Docker + 已 login ACR）：**

```bash
docker login crpi-pufgcnkw5cd3g9j0.cn-shenzhen.personal.cr.aliyuncs.com
npm run docker:push          # 必须：同时 push :<version> 与 :latest（另保留 :v<version>）
# 或离线包：npm run pack     # 生成 TripLedger-Installer-v*.zip（内含 tar）
```

**推荐 compose（版本由 `.env` 控制）：**

```yaml
services:
  tripledger:
    image: crpi-pufgcnkw5cd3g9j0.cn-shenzhen.personal.cr.aliyuncs.com/circe/app:${TRIPLEDGER_VERSION:-latest}
    container_name: tripledger
    restart: unless-stopped
    ports:
      - "8090:8090"
    volumes:
      - ./pb_data:/pb_data
      - ./pb_hooks:/app/pb_hooks
```

同目录 `.env`（可复制仓库内 `deploy/.env.server.example`）：

```bash
TRIPLEDGER_VERSION=latest
```

**服务器（推荐一键安装）：** 机器已装 Docker 后执行：

```bash
curl -fsSL https://gitee.com/PencilSilent/trip-ledger/raw/main/deploy/tripledger_install.sh | sudo bash
# 钉死版本安装示例：
# TRIPLEDGER_VERSION=2.0.1 sudo -E bash deploy/tripledger_install.sh
```

会自动创建 `/opt/TripLedger`、写入 `docker-compose.yml` + `.env`、`docker pull` 并启动。

**服务器（离线）：** 解压 `TripLedger-Installer-*.zip`，在解压目录执行 `sudo bash tripledger_install.sh`（优先用包内 compose/脚本；有 tar 时也可 `bash tripledger.sh start`）。

- 网页：`http://服务器IP:8090/` · 管理后台：`/_/` · App 扫码：`/connect.html`  
- 停止 / 日志：`bash tripledger.sh stop` · `logs`  
- **升级**：改 `.env` 中的 `TRIPLEDGER_VERSION` 后 `bash tripledger.sh update`，或覆盖新的 `tripledger.tar` 再 `start`（`./pb_data` 不丢）  
- **首次**：空库执行 `start` / `tripledger_install.sh` 即可（自动迁移 + 随机超管密码，见终端横幅）  
- **邮件**：须在后台 Settings → Mail 配置 SMTP（推荐 QQ：`smtp.qq.com:587` + 授权码）；填法与测试见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#配置邮件settings--mail)  
- **版本握手**：镜像含 `/server_version.json`。同主版本允许短暂错位（顶部软提示）；跨主版本或客户端新于服务端会全屏拦截。断网不拦截。  

#### 如何匹配对应版本（开源自建务必读）

1. **原则**：手机 APK 版本号 = 服务端镜像 Tag = `.env` 里的 `TRIPLEDGER_VERSION`（不要带 `v` 前缀）。
2. 若你下载了 **v2.0.1** 的 APK：在服务器部署目录把 `.env` 改为 `TRIPLEDGER_VERSION=2.0.1`，再执行：

```bash
cd /opt/TripLedger   # 或你的安装目录
docker compose pull
docker compose up -d
# 或：bash tripledger.sh update
```

即可拉取镜像 `.../app:2.0.1`，与 APK 对齐。
3. 升级前先到 [Gitee Releases](https://gitee.com/PencilSilent/trip-ledger/releases) 确认 APK 与服务端版本；**不要只 pull `latest` 却继续用旧 APK**。
4. Release 正文会写明镜像 Tag 须与该版本一致，便于对照。

> 安全组放行 **8090**。生产机只需 Docker，无需 Node。
### 2. 客户端 · Download the App

1. 前往 [Gitee Releases](https://gitee.com/PencilSilent/trip-ledger/releases)（或 GitHub）下载与服务端 **同版本** 的 `TripLedger-*-android.apk`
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
