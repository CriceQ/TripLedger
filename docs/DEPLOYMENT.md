# 部署与发版指南

拾旅提供两类产物：**服务端（Docker + PocketBase）** 与 **Android 客户端（APK）**。

**生产标准路径（强制约定）：`/opt/TripLedger`**  
代码、`docker compose`、数据目录都放在这里，别人照抄命令即可。

---

## 一、服务端：三步走（傻瓜式）

前提：已安装 Docker（含 `docker compose` 插件），安全组放行 **8090**。建议内存 ≥ 2GB（完整镜像要跑 `npm` 构建）。

```bash
# 1. 创建标准目录并拉取代码
mkdir -p /opt/TripLedger/pb_data
cd /opt/TripLedger
git clone https://gitee.com/PencilSilent/trip-ledger.git .

# 2. 构建并一键启动（前端 dist + pb_migrations 打进镜像；数据挂到 /opt/TripLedger/pb_data）
docker compose -f docker-compose.prod.yml up -d --build

# 3. 首次初始化（只需做一次）
# 3.1 打开 http://服务器IP:8090/_/ 创建 PocketBase 超级管理员
# 3.2 在服务器上初始化基础集合与规则（需 Node.js；或把脚本拷到能连该 PB 的机器执行）：
#     export PB_URL=http://127.0.0.1:8090
#     export ADMIN_EMAIL=你的管理员邮箱
#     export ADMIN_PASSWORD=你的管理员密码
#     node scripts/setup-pb.cjs
```

完成后：

| 入口 | 地址 |
|------|------|
| 网页版 | `http://服务器IP:8090/` |
| 管理后台 | `http://服务器IP:8090/_/` |
| App 扫码配置 | `http://服务器IP:8090/connect.html` |

### 目录约定

| 路径 | 作用 |
|------|------|
| `/opt/TripLedger` | 仓库根目录（Dockerfile / compose / 源码） |
| `/opt/TripLedger/pb_data` | 宿主机数据（用户、账单、上传文件）；**升级勿删** |
| 镜像内 `/app/pb_public` | 构建产物前端（不挂宿主机，避免盖住镜像） |
| 镜像内 `/app/pb_migrations` | Schema 迁移；`serve` 启动时自动执行 |

### 升级（保留数据）

```bash
cd /opt/TripLedger
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

新迁移随镜像自动应用，一般无需手工 `migrate up`。

### 常用命令

```bash
docker compose -f docker-compose.prod.yml logs -f
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml down   # 不删 /opt/TripLedger/pb_data
```

> 国内若构建时拉 PocketBase 二进制失败：把官方 zip 放到仓库 `offline/pocketbase_linux_amd64.zip` 后再 `--build`（见 Dockerfile 注释）。

### 本地试用（非生产）

```bash
docker compose up -d --build
# 数据在项目下 ./pb_data
```

---

## 二、客户端发版 SOP（标准作业程序）

以下以版本 `1.2.41` 为例，请替换为实际下一版本号。

### 1. 改版本号

同步修改三处（保持一致）：

| 文件 | 字段 | 示例 |
|------|------|------|
| `package.json` | `"version"` | `"1.2.41"` |
| `android/app/build.gradle` | `versionCode` | 每次 +1，如 `42` |
| `android/app/build.gradle` | `versionName` | `"1.2.41"` |

> `versionCode` 必须单调递增，否则部分机型无法覆盖安装。  
> App 比较更新时主要看 `versionName`（与 `version.json` 的 `version`）。

### 2. 更新更新清单

编辑 `public/version.json`：

```json
{
  "version": "1.2.41",
  "apkUrl": "http://120.77.250.125/pb/downloads/TripLedger-1.2.41-android.apk",
  "iosUrl": "",
  "releaseNotes": [
    "这里写用户可见的更新说明"
  ],
  "notes": "多行说明可用 \\n 连接"
}
```

`apkUrl` 必须是 App 能访问到的最终下载地址。

### 3. 构建前端并同步 Android

```powershell
# 确认 JAVA_HOME 为 JDK 21（见 DEVELOPMENT.md）
npm run build
npx cap sync android
```

构建后确认 `dist/version.json` 已带上新版本（由 `public/version.json` 复制进产物）。

### 4. 打包 APK

```powershell
cd android
.\gradlew.bat :app:clean :app:assembleDebug
cd ..
```

产物：

```
android\app\build\outputs\apk\debug\app-debug.apk
```

按发版命名复制：

```
TripLedger-1.2.41-android.apk
```

### 5. 发布到「在线更新」通道

上传到更新服务器（路径以现网为准），保证 App 能访问 `version.json` 与 APK。

### 6. 同步代码与发行附注

```bash
git add package.json android/app/build.gradle public/version.json
git commit -m "发布 1.2.41：……"
git push origin main
git tag v1.2.41
git push origin v1.2.41
```

可选：在 Gitee「发行版」上传 APK。  
**注意**：Gitee Release 不能替代服务器上的 `version.json`（若 App 读 PocketBase 同源清单）。

### 7. 真机验证

1. 旧版 App → 设置/关于 → 检查更新  
2. 应提示新版本并可下载安装  
3. 确认签名一致（同一 keystore），否则无法覆盖安装  

一键发版也可用：`npm run release -- "更新说明"`（会询问是否含 Schema 变更）。

---

## 三、命名约定

| 产物 | 文件名 |
|------|--------|
| Android 客户端 | `TripLedger-<version>-android.apk` |
| 服务端 Docker 包 | `TripLedger-<version>-server-docker.zip` |
| Git Tag | `v<version>`（如 `v1.2.41`） |

不要使用 `*-debug.apk` 作为正式发版文件名（即使构建类型仍是 debug）。

---

## 四、数据库变更与升级

Schema 变更统一放在 [`pb_migrations/`](../pb_migrations/)，由镜像带上，**不要**再挂宿主机迁移目录，也**不要**再用 `scripts/add-*.mjs` 改生产库。

### 服务端有 Schema 更新时

```bash
cd /opt/TripLedger
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

容器 `serve` 会自动 `migrate up`。

### 与客户端发版顺序

1. 先部署含新迁移的服务端镜像并确认 Admin 里字段/表已在  
2. 再 `npm run release` 打 APK（脚本会询问是否含 Schema 变更）

### 排障

```bash
docker logs tripledger 2>&1 | tail -n 80
docker exec -it tripledger ./pocketbase migrate up --dir=/pb_data --migrationsDir=/app/pb_migrations
docker restart tripledger
```

新增迁移：

```bash
./pocketbase migrate create "add_xxx_field"
# 编辑 pb_migrations/<timestamp>_add_xxx_field.js → 提交 → 重建生产镜像
```

---

## 相关文档

- [DEVELOPMENT.md](./DEVELOPMENT.md) — 本机与跨设备开发  
- [SECURITY.md](./SECURITY.md) — 密钥与敏感文件规范  
- [pb_migrations/README.md](../pb_migrations/README.md) — 迁移目录约定
