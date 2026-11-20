# 服务端部署

| 文件 | 用途 |
|------|------|
| `tripledger_install.sh` | 一键安装到 `/opt/TripLedger` |
| `tripledger.sh` | 启停 / 升级 / 日志 |
| `docker-compose.yml` | 编排（仓库内用 `../pb_*`；安装包会改成扁平 `./pb_*`） |
| `.env.server.example` | 服务器 `.env` 模板 |
| `pb_public_thin/` | 公网薄落地页（覆盖镜像内完整 SPA） |

```bash
curl -fsSL https://gitee.com/PencilSilent/trip-ledger/raw/main/deploy/tripledger_install.sh | sudo bash
```

离线包：`npm run pack` → 解压后目录扁平，直接 `sudo bash tripledger_install.sh`。
