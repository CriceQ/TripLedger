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

- 若 `assembleDebug` 报错要求 `languageVersion=21`，请将 `JAVA_HOME` 指向 JDK 21。
- 本机可参考：`D:\private\project\Tool\jdk21\...`（路径因电脑而异，以你本机安装为准）。

PowerShell 临时指定 JDK 示例：

```powershell
$env:JAVA_HOME = "D:\private\project\Tool\jdk21\jdk-21.0.13+9"
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
java -version
```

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
│   └── .env                 # 真实环境变量（勿外传）
├── keys/
│   ├── debug.keystore       # 当前内测 debug 签名（或你的正式 .jks）
│   └── README-签名说明.txt   # alias / 密码备忘（仅私有云盘保存）
└── README.txt               # 可选：本机路径备忘
```

### 换电脑时的检查清单

1. 拉取最新代码：`git pull`
2. 从云盘拷贝 `.env` → 仓库根目录
3. 从云盘拷贝签名文件 → 本机约定位置（如 `%USERPROFILE%\.android\debug.keystore`，或项目 `keys/` 且已被 `.gitignore` 忽略）
4. `npm install`（依赖有变更时）
5. 确认 `JAVA_HOME`、Android SDK、`local.properties`
6. `npx cap sync android` 后再构建

> **绝对不要**把 `.env`、`.jks`、`.keystore` 通过 Git 提交或发到公开聊天。密钥丢失后，已安装用户将无法用新包覆盖升级。

---

## 日常开发命令

| 命令 | 说明 |
|------|------|
| `npm run dev` | Vite 本地开发 |
| `npm run build` | 生产构建前端到 `dist/` |
| `npm run lint` | oxlint 检查 |
| `npx cap sync android` | 把 Web 资源同步进 Android 工程 |

更多产品与部署说明见 [DEPLOYMENT.md](./DEPLOYMENT.md)；安全红线见 [SECURITY.md](./SECURITY.md)。
