# 安全规范

拾旅涉及服务器地址、签名密钥与用户数据。跨设备开发时，**代码走 Git，机密走私有云盘**。

---

## 禁止提交到 Git 的文件

下列文件 / 模式**绝对不允许**进入版本库（`.gitignore` 已覆盖，仍请人工复查 `git status`）：

| 类型 | 示例 / 模式 | 原因 |
|------|-------------|------|
| 环境变量 | `.env`、`.env.local`、`.env.*`（除 `.env.example`） | 可能含私有服务器、密钥、内网地址 |
| Android 签名 | `*.jks`、`*.keystore` | 丢失或泄露都会导致无法安全发版 / 被伪造 |
| 本机 SDK 配置 | `android/local.properties` | 含本机绝对路径，且无协作价值 |
| 云厂商密钥 | `google-services.json`、`*.pem`、`*.p12` | 推送 / HTTPS 等凭证 |
| 构建产物 | `*.apk`、`*.aab`、`android/app/build/` | 体积大且易误带调试信息 |
| 本地数据 | `pb_data/` | 可能含真实用户库 |

仓库中**允许**存在的模板：

- `.env.example` — 无真实密钥的变量说明  
- 文档中的示例 URL / 占位符  

提交前自检：

```bash
git status
git diff --cached
# 若出现 .env / .jks / .keystore / local.properties → 立刻取消暂存，勿 commit
```

---

## 密钥与跨设备备份

### 私有云盘（唯一推荐同步通道）

```
E:\Software\Common\SeaDrive\seadrive_root\seadrive_root\我的资料库\拾旅Wi
```

建议：

```
拾旅Wi/
├── env/.env
└── keys/
    ├── debug.keystore      # 或正式发布用 .jks
    └── README-签名说明.txt  # alias、密码（仅放私有云盘）
```

### 必须遵守

1. **密钥只用私有云盘多端同步备份**，不要发邮件、不要公开网盘、不要贴到 Issue/聊天。  
2. **一旦签名密钥丢失，无法用新包覆盖已安装应用**（需卸载重装或换 `applicationId`，用户数据与更新链路都会受影响）。  
3. 换电脑时：先同步云盘中的 `.env` 与 keystore，再构建发版。  
4. 正式对外分发前，评估是否升级为独立 **release keystore**（仍放私有云盘，仍不进 Git）。  

### 当前内测签名备忘（debug）

若仍使用 Android 默认 debug 库：

| 项 | 值 |
|----|-----|
| 文件 | `debug.keystore` |
| alias | `androiddebugkey` |
| storePassword / keyPassword | `android` |

正式环境请自行更换强密码，并只把密码写在私有云盘说明文件中。

---

## 环境变量注意点

- 开源 / 分发给他人的 APK：**不要**在 `.env` 里写死私人服务器 IP。  
- `VITE_POCKETBASE_URL` 仅构建期回退；运行时以 App 内配置为准。  
- 服务器上的 `version.json` 会暴露 APK 下载 URL，请确保下载通道与签名策略符合你的发布对象。  

---

## 事故响应（简版）

| 情况 | 建议 |
|------|------|
| 误提交 `.env` / 密钥 | 立刻轮换相关密码与密钥；从 Git 历史清除敏感文件；视情况作废旧 keystore |
| keystore 疑似泄露 | 停止用该密钥发版；评估是否需要换包名或强制卸载说明 |
| keystore 丢失且无备份 | 无法覆盖升级；只能引导用户卸载后安装新签名包 |

更多开发与发版流程见 [DEVELOPMENT.md](./DEVELOPMENT.md)、[DEPLOYMENT.md](./DEPLOYMENT.md)。
