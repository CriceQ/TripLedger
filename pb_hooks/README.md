# pb_hooks · PocketBase 服务端扩展

本目录下的 `*.pb.js` 会在 PocketBase 启动时加载（`--hooksDir=/app/pb_hooks`）。

## 当前路由

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/stats/cross-space` | 跨账本总收支（按币种）+ 月度支出趋势；需登录且为账本成员 |
| GET | `/api/stats/daily-summary` | 单账本日常统计：总收支、分类、按月；跨度≤31 天附带按日 |
| POST | `/api/import/expenses-batch` | 备份恢复：事务批量写入账单（单批最多 500）；需登录且为账本成员 |

### POST `/api/import/expenses-batch`

```json
{
  "expenses": [
    {
      "spaceId": "<新账本 id>",
      "date": "2024-01-01",
      "time": "12:00",
      "amount": 12.5,
      "currency": "CNY",
      "category": "餐饮",
      "transactionType": "expense"
    }
  ]
}
```

- `createdBy` 强制为当前登录用户，忽略客户端伪造
- 响应：`{ "inserted": 500, "skipped": 0 }`
- 改 hooks 后需重启 PocketBase（`docker restart tripledger`）才能加载新路由

### 查询参数

- `spaceIds`（必填）：逗号分隔的账本 id
- `startDate` / `endDate`（可选，`YYYY-MM-DD`）：缺省为近 6 个自然月至今

### 响应要点

- **不做汇率折算**，金额按原币种分组（如 `{ "CNY": 100, "JPY": 2000 }`）
- 前端用本地汇率表折成基准币后再喂图表

## 本地 / 自托管测试

```bash
# 1. 确保 compose 挂载了本目录，且 CMD 带 --hooksDir=/app/pb_hooks
docker compose up -d

# 2. 看日志是否加载 hooks（不应有 JS 语法错误）
docker logs tripledger 2>&1 | head -n 80

# 3. 用已登录用户的 JWT 调用（浏览器登录后从 Application → Local Storage 取）
curl -sS -H "Authorization: Bearer <TOKEN>" \
  "http://127.0.0.1:8090/api/stats/cross-space?spaceIds=<SPACE_ID_1>,<SPACE_ID_2>"
```

未挂载 / 旧镜像未打入 hooks 时会返回 404，前端会提示升级服务器。
