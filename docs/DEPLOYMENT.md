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
2. 按 [scripts/README.md](../scripts/README.md) 导入集合与访问规则（**首次部署必要**）  
3. 网页版：`http://服务器IP:8090/`  
4. 扫码页：`http://服务器IP:8090/connect.html`  

数据目录挂载为 `./pb_data`（或生产机上的绝对路径）。升级时保留该目录即可不丢库：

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

## 相关文档

- [DEVELOPMENT.md](./DEVELOPMENT.md) — 本机与跨设备开发  
- [SECURITY.md](./SECURITY.md) — 密钥与敏感文件规范  
