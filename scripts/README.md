# Ops scripts

Schema / PocketBase maintenance helpers. **Do not put real passwords in these files.**

```bash
export PB_URL=http://127.0.0.1:8090
export ADMIN_EMAIL=admin@example.com
export ADMIN_PASSWORD=***
```

Common commands:

| Script | Purpose |
|--------|---------|
| `release.js` | 一键升版本、打 APK、上传 Gitee Release、写 `public/version.json` |
| `add-expense-logs.mjs` | 创建 `expense_logs` 集合（账单修改审计，级联删除） |
| `add-trip-budget.mjs` | 为 `trips` 增加选填 `budget` 数字字段（行程预算） |
| `add-protect-my-expenses.mjs` | 为 `users` 增加 `protectMyExpenses` 布尔字段 |
| `generate-icons.mjs` | Build app icons from `public/icon.svg` |
| `publish-ota.mjs` | Build + upload Capgo/HTTP OTA zip |
| `enable-space-cascade-delete.mjs` | Enable cascade delete on space relations |
| `enable-space-owner-and-leave-rules.mjs` | Owner field + leave/delete rules |
| `patch-spaces-owner-rules.mjs` | Restrict spaces update/delete to owner |
| `setup-pb.cjs` | Interactive PocketBase collection setup |
