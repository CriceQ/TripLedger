# 跨设备开发指南

本文说明如何在不同电脑上开发「拾旅 TripLedger」，并保证环境、机密文件与构建结果一致。

## 环境要求

| 工具 | 版本要求 | 检查命令 |
|------|----------|----------|
| Node.js | v20+（推荐 22） | `node -v` |
| npm | 随 Node 安装即可 | `npm -v` |
| Java JDK | 17+（本仓库 Android 构建当前需 **JDK 21**） | `java -version` |
| Android SDK | 与 `android/local.properties` 中 `sdk.dir` 一致 | Android Studio → SDK Manager |
| Android Studio | 建议最新稳定版 | 用于 SDK / 模拟器 / 真机调试 |
| Git | 任意较新版本 | `git --version` |
| （可选）Docker | 用于本地或服务器跑 PocketBase | `docker -v` / `docker compose version` |

### Java 提示

- 本仓库 Android 构建需 **JDK 21**（AGP / `languageVersion=21`）。勿用系统默认的 JDK 8。
- **优先**依赖 `android/gradle.properties` 里的 `org.gradle.java.home`，不必再改系统 `JAVA_HOME`。

### 仓库根目录约定

根目录只放**工具链强制**的契约文件；部署与运维一律进 `deploy/`：

| 保留在根 | 原因 |
|------|------|
| `package.json` / `package-lock.json` | npm 约定 |
| `vite.config.ts` / `tsconfig*.json` / `index.html` / `connect.html` | Vite 约定 |
| `capacitor.config.ts` | Capacitor 约定 |
| `Dockerfile` / `.dockerignore` | `docker build .` |
| `README.md` / `LICENSE` / `.gitignore` / `.env.example` | 开源与本地环境模板 |
| `src/` `public/` `android/` `docs/` `scripts/` | 源码与工具 |
| `pb_hooks/` `pb_migrations/` | PocketBase（镜像构建 COPY） |
| `deploy/` | compose、安装脚本、薄落地页、server env 模板 |
| `screenshots/` `offline/` | 文档截图、离线二进制占位 |

一次性调试脚本、截图、导出包请放 `_local/`（已 gitignore），不要丢在根目录。

---

## 本地打包环境说明

本项目的 Android 打包路径已锁死在配置文件中；Agent / 脚本应直接使用这些绝对路径，**不要探测系统环境变量、不要先试默认 JDK 再重试**。

| 配置文件 | 键 | 本机当前值 | 是否进 Git |
|----------|----|------------|------------|
| `android/gradle.properties` | `org.gradle.java.home` | `E:\Software\Office\Java\jdk21\jdk-21.0.13+9` | **提交**（无密码；换机改路径） |
| `android/local.properties` | `sdk.dir` | `E:\Software\Office\android-sdk` | **忽略**（勿提交） |
| `android/gradle/wrapper/gradle-wrapper.properties` | `distributionUrl` | `file:///E:/Software/Office/gradle/gradle-8.14.3-all.zip` | **提交** |

本机共用工具在 `E:\Software\Office\`：`Java\jdk21`（打包用）、`Java\jdk17`（备用）、`Java\jdk1.8.0_202`（系统旧 JDK，本项目不用）、`android-sdk`、`gradle`（8.14.3 与 9.3.1）、`nodejs`（含 npm 缓存 `node_cache` 和全局包 `node_global`）。签名密钥留在仓库的 `android/keystores/`，不放进公共工具目录。

换新电脑拉取代码后：

1. 编辑 `android/gradle.properties`，把 `org.gradle.java.home` 改成这台机器的 JDK 21 绝对路径（Windows 用双反斜杠，如 `E:\\Software\\Office\\Java\\jdk21\\jdk-21.0.13+9`）。
2. 编辑 `android/gradle/wrapper/gradle-wrapper.properties` 的 `distributionUrl`，指向本机 Gradle 压缩包，如 `file\:///E:/Software/Office/gradle/gradle-8.14.3-all.zip`。
3. 创建或编辑 `android/local.properties`（已被 `.gitignore`），写入：
   ```properties
   sdk.dir=E\:\\Software\\Office\\android-sdk
   ```
4. 验证（无需设置 `JAVA_HOME`）：
   ```powershell
   cd android
   .\gradlew.bat -version
   .\gradlew.bat assembleDebug
   ```
   `-version` 里 Daemon JVM 应指向 `gradle.properties` 中的 JDK。

---

## 首次拉取后的初始化

```bash
# 1. 克隆（或已有仓库则 git pull）
git clone git@gitee.com:PencilSilent/trip-ledger.git
cd trip-ledger

# 2. 安装依赖
npm install

# 3. 准备环境变量（见下一节「跨设备同步策略」）
#    从私有云盘拷贝真实 .env 到仓库根目录
#    或临时：copy .env.example .env

# 4. 同步 Capacitor Android 工程
npx cap sync android

# 5. 启动前端开发（可选）
npm run dev
```

Android 真机构建与安装（调试包）：

```powershell
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleDebug
# APK: android\app\build\outputs\apk\debug\app-debug.apk
```

`android/local.properties` 由本机生成，**不要提交**。内容示例：

```properties
sdk.dir=D\:\\path\\to\\android-sdk
```

---

## 跨设备同步策略（重点）

Git 只同步**代码**。下列文件必须走**私有云盘**，禁止进仓库：

| 文件 | 用途 | 云盘建议位置 |
|------|------|----------------|
| `.env` | 本地 / 构建期环境变量 | `...\拾旅Wi\env\.env` |
| `*.jks` / `*.keystore` | Android 签名密钥 | `...\拾旅Wi\keys\` |
| `android/local.properties` | 本机 SDK 路径 | 各电脑各自生成，可不放云盘 |

### 私有云盘根目录

```
E:\Software\Common\SeaDrive\seadrive_root\seadrive_root\我的资料库\拾旅Wi
```

建议目录结构：

```
拾旅Wi/
├── env/
│   └── .env                      # 真实环境变量（含 GITEE_*；勿外传）
├── keys/
│   ├── tripledger-release.jks    # 正式版签名
│   ├── tripledger-debug.jks      # 测试版「拾旅 Dev」签名
│   ├── keystore.properties       # 路径+密码副本 → 拷到 android/
│   └── README-签名说明.txt       # alias / 密码备忘（仅私有云盘）
├── 双环境打包说明.txt
└── README.txt
```

### 换电脑时的检查清单

1. 拉取最新代码：`git pull`
2. 从云盘拷贝 `env/.env` → 仓库根目录
3. 从云盘拷贝 `keys/tripledger-*.jks` → `android/keystores/`
4. 从云盘拷贝 `keys/keystore.properties` → `android/keystore.properties`（路径相对 `android/`）
5. `npm install`（依赖有变更时）
6. 确认 `android/gradle.properties` 的 JDK、`local.properties` 的 SDK
7. `npx cap sync android` 后再构建；双包说明见云盘「双环境打包说明.txt」

> **绝对不要**把 `.env`、`.jks`、`.keystore`、`keystore.properties` 通过 Git 提交或发到公开聊天。密钥丢失后，已安装用户将无法用新包覆盖升级。

---

## 日常开发命令

| 命令 | 说明 |
|------|------|
| `npm run dev` | Vite 本地开发 |
| `npm run build` | 生产构建前端到 `dist/` |
| `npm run lint` | oxlint 检查 |
| `npx cap sync android` | 把 Web 资源同步进 Android 工程 |

更多产品与部署说明见 [DEPLOYMENT.md](./DEPLOYMENT.md)；安全红线见 [SECURITY.md](./SECURITY.md)。
