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

Edit `.env`:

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

## Environment

| Variable | Description |
|----------|-------------|
| `VITE_POCKETBASE_URL` | PocketBase base URL (required for API) |

**Do not commit `.env`.** Only `.env.example` is tracked.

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
