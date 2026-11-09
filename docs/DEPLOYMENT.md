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
SMTP **不**自动配置——请按下一节填写，否则用户收不到注册验证邮件。

### 配置邮件（Settings → Mail）

安装成功后，用横幅里的超管账号打开 `http://服务器IP:8090/_/` → **Settings → Mail**。  
一键脚本不会写入 SMTP，必须人工配置一次。

#### 推荐填写（以 QQ 邮箱为例）

| 项 | 建议值 | 说明 |
|----|--------|------|
| Sender name | `拾旅` | 收件箱显示的发件人名称 |
| Sender address | 你的 QQ 邮箱，如 `xxx@qq.com` | 须与开通 SMTP 的邮箱一致 |
| Use SMTP mail server | **开启** | |
| SMTP server host | `smtp.qq.com` | |
| Port | `587` | 优先用 587；`465` 在部分环境会报 `EOF` |
| Username | **同 Sender address**（完整邮箱） | **不能留空**，留空会导致发信失败 |
| Password | QQ 邮箱 **授权码** | 不是 QQ 登录密码；在 QQ 邮箱网页 → 设置 → 账户 → POP3/SMTP 服务里生成 |
| TLS | `Auto (StartTLS)`（587） | 若坚持用 465，需明确开启 SSL/TLS |
| AUTH method | `PLAIN`（默认）即可 | |

其它邮箱（163、企业邮等）把 Host/Port/Username 换成对应 SMTP 即可，逻辑相同。

#### 常见坑

1. **Username 为空**：界面允许空着，但 QQ SMTP 会失败；务必填完整邮箱。  
2. **Password 用成登录密码**：必须用「授权码」。  
3. **Port 465 出现 `Raw error: EOF`**：多为 TLS 握手被掐断；改为 `587` + `Auto (StartTLS)` 再保存重试。  
4. **测试收件人写成 `admin@tripledger.local`**：这是本地假地址，外网 SMTP 发不出去；请填真实可收信的邮箱。

#### 怎么测试

1. 填完后先点 **Save changes**。  
2. 点 **Send test email**。  
3. Template 可选 **Verification**；Auth collection 选 `users`。  
4. **To email address** 填你自己的真实邮箱（如刚才的 QQ）。  
5. 点 **Send**；成功后再去 App 注册或点「重发验证邮件」验证整条链路。  
6. 若仍失败：核对授权码、Username、端口/TLS；并确认服务器能访问外网 `smtp.qq.com:587`（公司网有时会拦出站 SMTP）。

### 手工目录（可选）

目录只需：`docker-compose.yml`、`.env`（含 `TRIPLEDGER_VERSION`）、`tripledger.sh`、（可选）`tripledger.tar`、`pb_data/`。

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
App 启动时按 SemVer 比对：

| 情况 | 行为 |
|------|------|
| 完全一致 / 断网无清单 | 放行 |
| 同主版本且 App 偏旧（如 1.7.0 vs 1.8.0） | 放行 + 顶部「发现新版本」横幅 |
| App 主版本落后（如 1.x vs 2.x） | 全屏拦截，引导更新 APK |
| App 新于服务端 | 全屏拦截，提示管理员 `bash tripledger.sh update` |

`docker:push` 会同时推送 `:latest`、`:<version>`、`:v<version>`（历史版本 Tag 保留）。  
部署目录用 `.env` 的 `TRIPLEDGER_VERSION` 与 APK 严格对齐，示例见仓库 `.env.server.example` 与 README「如何匹配对应版本」。

---

## 客户端 APK

`npm run release -- "说明"`。有 Schema 变更时先推新服务端镜像 / 安装包并升级服务器，再发 APK。
