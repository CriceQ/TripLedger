# PocketBase Migrations

官方 JS 迁移目录（PocketBase `serve` / `migrate up` 自动读取）。

## 约定

- 文件名：`{unix秒}_{描述}.js`，按文件名排序执行。
- 每个文件一个 `migrate(up, down)`；`up` 尽量**幂等**（字段/集合已存在则跳过）。
- 只放 **Schema / 规则** 变更。需要回填业务数据的一次性脚本仍放在 `scripts/`。

## 与散装脚本的关系

历史 `scripts/add-*.mjs` / `scripts/patch-*.mjs` 已收编到本目录对应迁移。  
新环境：先 `setup-pb.cjs`（或等价初始化基础集合），再依赖本目录增量迁移。  
生产库若早已手工跑过旧脚本：首次部署本目录时，幂等 `up` 会 no-op，并写入 `_migrations` 历史。

## 本地新增迁移

```bash
# 容器内或本机 pocketbase 二进制
./pocketbase migrate create "add_xxx_field"
# 或在 Admin UI 改集合（默认 --automigrate 会生成文件）后整理进本仓库
```
