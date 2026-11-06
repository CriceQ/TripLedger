# 部署与发版指南

## 镜像仓库

阿里云 ACR（深圳个人版）：

```text
crpi-pufgcnkw5cd3g9j0.cn-shenzhen.personal.cr.aliyuncs.com/circe/app:latest
```

统一常量见 [`scripts/docker-image.mjs`](../scripts/docker-image.mjs)。

### 开发者推送

```bash
docker login crpi-pufgcnkw5cd3g9j0.cn-shenzhen.personal.cr.aliyuncs.com
npm run docker:push
```

Dockerfile 基础镜像默认走 DaoCloud（`docker.m.daocloud.io/library/...`），避免直连 Docker Hub 超时。

### 离线包

```bash
npm run pack
# → TripLedger-Installer-v<version>.zip
```

---

## 服务器（推荐：一键安装）

对方机器已装 Docker 后，**一条命令**即可（会创建 `/opt/TripLedger`、pull 镜像并启动）：

```bash
curl -fsSL https://gitee.com/PencilSilent/trip-ledger/raw/main/tripledger_install.sh | sudo bash
```

或下载 `tripledger_install.sh` 后：

```bash
sudo bash tripledger_install.sh
```

空库首次会自动：跑镜像内迁移 + 随机超管密码 + 探测局域网 IP 写入 Application URL；终端高亮打印凭证。  
SMTP **不**自动配置——请登录后台 Settings → Mail 自行填写（否则用户收不到验证邮件）。

### 手工目录（可选）

目录只需：`docker-compose.yml`、`tripledger.sh`、（可选）`tripledger.tar`、`pb_data/`。

```bash
cd /opt/TripLedger
bash tripledger.sh start    # 无本地镜像时请先 docker pull，或直接用 tripledger_install.sh
```

| 项 | 默认行为 |
|----|----------|
| 超管邮箱 | `admin@tripledger.local`（可用 `TRIPLEDGER_ADMIN_EMAIL` 覆盖） |
| 超管密码 | 首次随机 8 位（可用 `TRIPLEDGER_ADMIN_PASSWORD` 覆盖）；**只打印一次，请保存** |
| Application URL | `http://局域网IP:8090`（可用 `TRIPLEDGER_APP_URL` 覆盖）；公网请事后在后台改 |

已有 `pb_data/.tripledger_bootstrapped` 时不会重置密码或改 AppURL。

升级（在线）：

```bash
bash tripledger.sh update   # docker pull + 重建容器；pb_data 保留
```

离线：覆盖新的 `tripledger.tar` 后再 `bash tripledger.sh start`。

### 客户端 ↔ 服务端版本握手

镜像内静态文件 `/server_version.json` 与 `package.json` 版本一致（`docker:push` / `npm run build` 自动写入）。  
App 启动时拉取该文件：**必须与 App 版本完全一致**才可进入；App 偏旧走更新，服务端偏旧提示 `docker compose pull`。

---

## 客户端 APK

`npm run release -- "说明"`。有 Schema 变更时先推新服务端镜像 / 安装包并升级服务器，再发 APK。
