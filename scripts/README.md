# Ops scripts

运维与打包辅助脚本。**Schema 变更请改 [`pb_migrations/`](../pb_migrations/)**，不要再新增 `add-*` / `patch-*` 散装改库脚本。

```bash
export PB_URL=http://127.0.0.1:8090
export ADMIN_EMAIL=admin@example.com
export ADMIN_PASSWORD=***
```

## 常用命令

| Script | Purpose |
|--------|---------|
| `release.js` | 一键升版本、打 APK、上传 Gitee Release、写 `public/version.json`（含 Schema 闸门） |
| `setup-pb.cjs` | **首次部署**：Interactive PocketBase 基础集合与规则初始化 |
| `generate-icons.mjs` | Build app icons from `public/icon.svg` |
| `publish-ota.mjs` | Build + upload Capgo/HTTP OTA zip |
| `android-apk.js` / `copy-apk.js` | 本地打 APK / 复制产物 |

## 已收编到 pb_migrations（勿再对生产执行）

| 旧脚本 | 对应迁移 |
|--------|----------|
| `patch-expense-created-by.mjs` | `1700000001_add_expense_created_by.js` |
| `add-expense-metadata.mjs` | `1700000002_add_expense_metadata.js` |
| `add-trip-budget.mjs` | `1700000003_add_trip_budget.js` |
| `add-trip-fx-rates.mjs` | `1700000004_add_trip_fx_rates.js` |
| `add-protect-my-expenses.mjs` | `1700000005_add_protect_my_expenses.js` |
| `add-expense-logs.mjs` | `1700000006_create_expense_logs.js` |
| `patch-space-member-rules.mjs` | `1700000007` + `1700000008` |
| `patch-users-view-rule.mjs` | `1700000008_patch_users_co_member_view_rule.js` |
| `enable-space-owner-and-leave-rules.mjs` / `patch-space-owner-and-delete-rule.mjs` | `1700000009`～`1700000011` |
| `patch-spaces-owner-rules.mjs` | `1700000011_patch_spaces_owner_rules.js` |
| `enable-space-cascade-delete.mjs`（Schema 部分） | `1700000012_enable_space_relation_cascades.js` |

## 仍可作运维的数据脚本

| Script | Purpose |
|--------|---------|
| `enable-space-cascade-delete.mjs` | **数据**回填 trips.space + 清理孤儿行程（Schema 已迁移） |
| `enable-space-owner-and-leave-rules.mjs` | **数据**回填 spaces.owner（Schema 已迁移） |
| `backfill-expense-created.mjs` | 回填 expenses.createdBy |
| `verify-excel-metadata.mjs` | 校验导出元数据 |

发版与库表顺序见 [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md)「数据库变更与升级」。
