# 部署与发版指南

拾旅提供两类产物：**服务端（Docker + PocketBase）** 与 **Android 客户端（APK）**。  
App 内全量更新依赖服务器上的 `version.json` + APK 下载地址。

---

## 一、服务端部署（Docker）

### 方式 A：从仓库直接构建（需能访问外网拉 PocketBase）

仓库根目录已有 `Dockerfile` 与 `docker-compose.yml`：

```bash
git clone git@gitee.com:PencilSilent/trip-ledger.git
cd trip-ledger
docker compose up -d --build
```

然后：

1. 打开 `http://服务器IP:8090/_/`，创建 PocketBase 管理员  
2. 首次：用 [scripts/setup-pb.cjs](../scripts/setup-pb.cjs) 初始化基础集合与规则；镜像内 `pb_migrations/` 会在 `serve` 时自动补齐后续 Schema  
3. 网页版：`http://服务器IP:8090/`  
4. 扫码页：`http://服务器IP:8090/connect.html`  

数据目录挂载为 `./pb_data`（或生产机上的绝对路径）。升级时保留该目录即可不丢库；`pb_migrations` 变更随镜像生效：

```bash
git pull
docker compose up -d --build
```

### 方式 B：Release 一键包（离线友好）

发行包命名：`TripLedger-<version>-server-docker.zip`  

内含预构建 `dist/`、离线 `pocketbase_linux_amd64.zip`、离线版 `Dockerfile`。解压后：

```bash
docker compose up -d --build
```

### 生产机注意（当前私有部署）

- 公网示例：`http://120.77.250.125/pb/` 反代到容器 `8090`  
- 静态资源与更新清单可落在宿主机：`/opt/pocketbase/pb_public/`  
  - `version.json` → App 检查更新  
  - `downloads/TripLedger-*-android.apk` → APK 下载  
- 云厂商安全组放行 **8090**（或你反代的 80/443）

常用命令：

```bash
docker compose logs -f
docker compose ps
docker compose down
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

（可选）同时打服务端 zip，命名：`TripLedger-1.2.41-server-docker.zip`。

### 5. 发布到「在线更新」通道

上传到更新服务器（路径以现网为准）：

```text
/opt/pocketbase/pb_public/downloads/TripLedger-1.2.41-android.apk
/opt/pocketbase/pb_public/version.json
```

校验：

```bash
curl -s http://127.0.0.1:8090/version.json
curl -sI http://127.0.0.1:8090/downloads/TripLedger-1.2.41-android.apk
```

公网应可访问：

- `http://120.77.250.125/pb/version.json`
- `http://120.77.250.125/pb/downloads/TripLedger-1.2.41-android.apk`

### 6. 同步代码与发行附注

```bash
git add package.json android/app/build.gradle public/version.json
git commit -m "发布 1.2.41：……"
git push origin main
git tag v1.2.41
git push origin v1.2.41
```

可选：在 Gitee「发行版」上传 APK / server-docker.zip，方便未配置私有云的人下载。  
**注意**：Gitee Release 不能替代服务器上的 `version.json`，App 默认读 PocketBase 同源清单。

### 7. 真机验证

1. 旧版 App → 设置/关于 → 检查更新  
2. 应提示 `1.2.41` 并可下载安装  
3. 确认签名一致（同一 keystore），否则无法覆盖安装  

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

Schema 变更统一放在仓库根目录 [`pb_migrations/`](../pb_migrations/)（PocketBase 官方 JS Migration）。  
**不要再**用 `scripts/add-*.mjs` / `scripts/patch-*.mjs` 改线上库（已收编；仅数据回填类脚本可保留作运维）。

### 自动迁移（推荐）

生产 `docker-compose.prod.yml` **不挂载**宿主机 `pb_migrations`，迁移文件由镜像 `COPY` 打入 `/app/pb_migrations`。

服务端有 Schema 更新时：

```bash
cd /opt/tripledger   # 或你的部署目录
git pull   # 若目录不是 git 仓库，则同步含 pb_migrations 的构建上下文后执行下一行
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

PocketBase 容器执行 `serve` 时会**自动**对尚未应用的迁移跑 `migrate up`，一般无需手工操作。  
生产 **不要** 再挂载宿主机 `pb_migrations`（避免空目录或旧文件盖住镜像内迁移）。

本地若要热挂迁移目录（免每次 rebuild）：

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

### 与客户端发版的顺序

1. 合并并部署含新 `pb_migrations` 的服务端镜像（上一步）  
2. 确认迁移成功（见下节「如何验证」）  
3. 再跑 `npm run release` 打 APK  

`npm run release` 在升版本 / `build` / 打 APK **之前**会强制询问是否含 Schema 变更；答 `y` 时须确认服务端已迁移，否则中止发版。

### 手动迁移（排障）

若自动迁移未生效，可进容器执行：

```bash
docker exec -it tripledger ./pocketbase migrate up
docker restart tripledger
```

`migrate up` 后需要重启 `serve`，以便刷新集合缓存。

### 如何验证

```bash
# 容器日志里应出现 Applied … 或无新迁移可应用
docker logs tripledger 2>&1 | tail -n 80

# 在 Admin UI：http://服务器/_/ → Collections，确认新字段/新表已存在
# 或查内部表（只读排查）：
docker exec -it tripledger ./pocketbase migrate history
```

首次把历史散装脚本收编进 `pb_migrations` 时：迁移文件写成**幂等**（字段已存在则跳过）。生产库若早已改过 Schema，首次部署只会写入 `_migrations` 历史、不会重复加字段。

### 新增迁移的开发流程

```bash
# 本机或容器内
./pocketbase migrate create "add_xxx_field"
# 编辑 pb_migrations/<timestamp>_add_xxx_field.js
# 提交仓库 → 发服务端镜像 → 再发客户端
```

---

## 相关文档

- [DEVELOPMENT.md](./DEVELOPMENT.md) — 本机与跨设备开发  
- [SECURITY.md](./SECURITY.md) — 密钥与敏感文件规范  
- [pb_migrations/README.md](../pb_migrations/README.md) — 迁移目录约定
