# 拾旅 TripLedger · 项目交接与架构全景

> 用途：开启新 Cursor 对话时的主脑上下文。当前应用版本 **v2.1.1**。  
> 仓库：`D:\private\project\TripLedger`（Gitee：`PencilSilent/trip-ledger`）  
> 协作约定：**主脑规划 + 模块单开**；日常只提交，**禁止擅自发版**。用户说「发版」= 一整套：`npm run release`（Gitee）+ `npm run docker:push`（同版本镜像）。手机冒烟用 `npm run build:android:debug`（拾旅 Dev）。

---

## 1. 项目定位与技术栈

**一句话**：自托管、日系极简的「日常 + 旅行」双轨记账 App（多账本、收支分离、服务端聚合统计、Capacitor Android 壳）。

| 层 | 技术 | 版本（以 `package.json` 为准） |
|---|---|---|
| 前端 | React + TypeScript + Vite | React **19.3** / TS **~7.0** / Vite **8.3** |
| 样式 | Tailwind CSS | **4.3**（`@tailwindcss/vite`） |
| 图表 | Recharts | **3.10** |
| 动画 | Framer Motion | **14.9** |
| 后端 | PocketBase + `pb_hooks` | 客户端 SDK **0.28**；服务端自托管 Docker |
| 原生壳 | Capacitor Android | **8.6** |
| 其他 | PocketBase 实时同步、Excel/CSV、二维码、定位、分享 | 见 dependencies |

**双包并存**

| 包 | 包名 | 桌面名 | 命令 |
|---|---|---|---|
| Dev 冒烟 | `com.travel.expense.debug` | 拾旅 Dev | `npm run build:android:debug` → `releases/TripLedger-dev-debug.apk` |
| 正式版 | `com.travel.expense` | 拾旅 | 仅用户明确说「发版」后：`npm run release` + `npm run docker:push` |

Android 打包 **不要探测系统 JDK**，直接用 `android/gradle.properties` 的 `org.gradle.java.home`（本机 JDK21）与 `android/local.properties` 的 `sdk.dir`。详见 `docs/DEVELOPMENT.md`。

Agent 硬规范见根目录 `.cursorrules`（发版隔离、文件行数分级预算、SRP、交付自检报告）。

---

## 2. 核心目录树（业务职责）

```
TripLedger/
├── src/
│   ├── pages/                 # 路由级页面：只组合，少写复杂请求
│   │   ├── DailyLedgerPage    # 日常首页（流水 / 统计 Tab）
│   │   ├── TripDetail         # 日常明细 & 旅行详情（共用状态机，size-exempt）
│   │   ├── LedgerPage         # 账本列表 / 切换 / 邀请
│   │   ├── Settings / Login / ConnectPage ...
│   ├── components/
│   │   ├── business/
│   │   │   ├── daily/         # 日常：流水、统计面板、区间 Sheet、排行
│   │   │   ├── summary/       # 汇总洞察：构成 / 按日 / 月度、热力、柱图
│   │   │   ├── expense/       # 记账表单、列表、草稿、快捷标签
│   │   │   ├── trip/          # 行程卡片、封面、创建
│   │   │   ├── ledger/        # 账本 UI、邀请、危险操作确认
│   │   │   ├── settings/      # 设置卡片
│   │   │   └── shared/        # 结算等跨场景
│   │   ├── layout/            # MainShell、导航壳、图标
│   │   └── ui/                # ConfirmModal、DatePicker、SegmentedControl…
│   ├── hooks/                 # 状态机 / 同步（不返回 JSX）
│   │   ├── useSpaceSession    # 多账本会话、切换、spaceType
│   │   ├── useDailyStatsExpenses  # 日常统计：summary + 短区间明细
│   │   └── expense/useExpenseSync # 按账本拉取 / 实时合并
│   ├── api/                   # PocketBase 客户端与自定义路由封装
│   │   ├── stats/dailySummary.ts   # GET /api/stats/daily-summary
│   │   ├── stats/crossSpace.ts     # GET /api/stats/cross-space
│   │   ├── spaces/ expenses/ trips/ …
│   ├── utils/                 # 纯函数：dailyLedger、折汇、格式化金额/时间
│   ├── types/ lib/ theme/ config/
│   └── …
├── pb_hooks/                  # 服务端聚合与批量导入（改后需重启 PB）
├── pb_migrations/             # Schema 迁移
├── android/                   # Capacitor 工程（双签名 Dev/Prod）
├── scripts/                   # release / android-apk / docker-push（发版隔离）
└── docs/                      # DEVELOPMENT / DEPLOYMENT / SECURITY
```

**SRP 红线（必须遵守）**

- `pages/`：取数编排 + 布局组合  
- `components/`：**禁止**直接打 PocketBase、禁止复杂全局写入  
- `hooks/`：状态与副作用，**不返回 JSX**  
- `utils/`：纯函数，无 React  

文件体积：组件硬上限约 200 行；确需一体保留的巨石必须文件头 `// size-exempt: <可核验理由>`。禁止「碎片山」（同职责拆成一堆 20–40 行文件）。

---

## 3. 关键数据流

### 3.1 PocketBase Hooks 后端聚合

| 路由 | 作用 |
|---|---|
| `GET /api/stats/daily-summary?spaceId&startDate&endDate` | 单日常账本：总收支、分类、按月；**跨度 ≤31 天才返回 `daily[]`** |
| `GET /api/stats/cross-space` | 跨账本总览（原币种分组） |
| `POST /api/import/expenses-batch` | 备份恢复批量写入（单批 ≤500） |

要点：

- Hooks **只按原币种 SUM/GROUP**，**不做汇率折算**；前端用本地汇率表折基准币后再喂图。  
- `transactionType` 空值按 `expense` 处理（`COALESCE`）。  
- 前端入口：`src/api/stats/dailySummary.ts` → `useDailyStatsExpenses` → `DailyStatsPanel` / `Summary`。  
- 长区间：**禁止**为画日历/每日柱去全量拉明细；图表靠 summary，明细仅 ≤31 天按需拉。

### 3.2 多账本切换

- 账本 `spaceType`：`daily`（日常）| `travel`（旅行）。  
- `useSpaceSession` 持有 `currentSpaceId`，`switchSpace` 切换后：  
  - 同步链路按新 `spaceId` + `spaceType` 重拉（`useExpenseSync` / `useTripsController`）。  
  - **日常**账单在 PB 仍需 `tripName`，统一挂隐藏占位名 `日常`（`DAILY_LEDGER_TRIP_NAME`），UI 不当行程展示。  
- 日常全局过滤轴是 **`dateRange`（start/end）**，流水分页 + 统计 summary 都以此为界。  
- 旅行按行程（城市）组织；日常按月份/区间统计。

### 3.3 收支分离

- 字段：`expense.transactionType` ∈ `expense` | `income`（缺省当支出）。  
- UI 一级 Tab：全部 / 支出 / 收入；二级才是分类。  
- **收入没有「按日」洞察**（无热力/柱组合）；停在按日时必须回落「构成」。  
- 构成图 / 月度图按 `moneyMode` 切换数据口径；结余大盘 = 收入 − 支出。  
- 从构成点分类时：若当前仍在「全部」，必须**先切到支出/收入一级再设细分类**，否则 effect 会立刻清掉 `detailSub`（见踩坑 #3）。

### 3.4 日常统计洞察（当前实现）

`DailyInsightView = 'pie' | 'day' | 'month'`（已去掉独立 `heat` 槽）。

| 档 | 含义 |
|---|---|
| 构成 | 环形 + 分类列表（compact） |
| 按日 | **同槽**：压缩热力 + 精简柱图（`DailyByDayInsight`），共用 `selectedDay` |
| 月度 | 月对比柱 |

门禁：`allowsDayCharts(dateRange)` ≡ 含端点跨度 **≤31 天**；否则强制离开按日 → 月度（收入 → 构成）。

---

## 4. 历史踩坑备忘（Top 5，禁止重蹈）

### ① 全量拉取 / 长区间图表卡死

- **现象**：整年或超长区间在前端画日历格 / 每日柱，主线程卡死、列表爆炸。  
- **铁律**：  
  - 图表走 `daily-summary`；`daily` 仅 ≤31 天由服务端下发。  
  - 前端 `allowsDayCharts` 双重门禁；长区间只留月度/构成。  
  - 流水用服务端分页；**禁止**依赖「整本账本全量数组」渲染日常流水/统计。

### ② 筛选 / 洞察状态污染

- **现象**：切收入仍停在日历/每日；切账本或改区间后 `selectedDay` 落在区间外；切 Tab 带回错误 insight。  
- **铁律**：  
  - 收入 Tab：强制 `insightView` 离开 `day`。  
  - `selectedDay` 必须随 `dateRange` 校验，出界清空或回落默认日。  
  - 洞察与列表筛选是同一套 `selectedDay`，离开「按日」时要 toggle 清掉按日筛（见 `Summary` 顶栏切换逻辑）。

### ③ 分类切换「闪一下」/ 弹窗与筛选闪烁

- **现象**：在「全部」下点构成分类，`detailSub` 被 effect 立刻清掉 → UI 闪一下；多套 Confirm 壳层导致交互抖动。  
- **铁律**：  
  - 日常从汇总点分类：先对齐 `detailTx`（支出/收入）再设 `detailSub`（`TripDetail.switchSub`）。  
  - Confirm 已合并到统一 `ConfirmModal` API，业务侧薄包装；不要再复制五套几乎相同的 Confirm 文件。  
  - 移动端去掉默认 tap highlight（`-webkit-tap-highlight-color: transparent`），避免「假闪烁」。

### ④ Hooks `COUNT(*)` 恒为 0（「共 0 笔」）

- **现象**：服务端笔数永远 0，顶栏「共 X 笔」错误。  
- **根因**：PocketBase JSVM `DynamicModel` 对整型 COUNT 写入失败。  
- **铁律**：Hooks 用 `CAST(COUNT(*) AS REAL)` + `.one()`；前端若 `totalCount` 仍为 0，用 `getList.totalItems` 兜底（`useDailyStatsExpenses`）。**不要「修前端显示」掩盖 hooks 类型坑。**

### ⑤ 为压行数切碎强相关状态机 / 擅自发版

- **现象**：半截拆分导致双向同步、筛选、洞察逻辑散落；或「顺手 release」污染正式版。  
- **铁律**：  
  - 职责 > 可读性 > 行数；巨石可 `size-exempt`，禁止碎片山。  
  - Dev 冒烟 ≠ 正式发版；升版本号 / Gitee Release / 同版本镜像 / 改线上 `version.json` **必须用户明确指令**。用户说发版时 Gitee 与镜像一起做。  
  - Android 构建禁止探测系统 JDK8 再重试。

---

## 5. 未完待续 ·「日常统计按日合并」

### 5.1 目标（产品）

用户嫌「构成 | 日历 | 每日 | 月度」切换过多。合并为：

**构成 | 按日 | 月度**

- **按日** = 上：压缩热力日历；下：精简每日柱图；**总高度可控，约不超过「构成」**。  
- 柱图 `max-h ≈ 120px`；热力格子缩小（约 `h-5`），摘要只保留一处（柱图脚注）。  
- **默认**进入统计（≤31 天）落在「按日」，并高亮今天（今天在区间内时）。  
- 热力 ↔ 柱 **双向**绑定同一 `selectedDay`。  
- 「清除筛选」→ 回按日 + 高亮今天（非默认日或有细分类时才显示清除）。  
- **收入 / 长区间无按日**（收入→构成；长区间→月度）。

### 5.2 代码落点（本对话已实现，待真机验收）

| 文件 | 角色 |
|---|---|
| `SummaryHeader.tsx` | 三档：构成 / 按日 / 月度 |
| `DailyInsightPanel.tsx` | `DailyInsightView = pie \| day \| month`；day → `DailyByDayInsight` |
| `DailyByDayInsight.tsx` | 组合：compact 热力 + compact 柱 |
| `DailyHeatmap.tsx` | `compact` / `hideCaption` |
| `DailyDayBars.tsx` / `DailyDayCompare.tsx` | `compact`（约 120px，无柱顶 Label） |
| `DailyStatsPanel.tsx` / `TripDetail.tsx` | 默认 `day`、种子今天、清除回按日+今天、收入兜底 |
| `Summary.tsx` | `safeInsightView` 去掉独立 `heat` |

**已打 Dev 包**：`releases/TripLedger-dev-debug.apk`（未正式发版）。

### 5.3 新对话建议验收清单

1. ≤31 天：默认「按日」，今天高亮；点格子/柱互相同步筛列表。  
2. 总高度目测 ≤ 构成档；无双页级叠高。  
3. 切收入：只剩构成|月度；切回支出可回按日。  
4. 跨度 >31 天：无按日，落月度。  
5. 清除筛选：细分类清空 + 回到今天高亮 + 按日。  
6. 再点同一天：可取消按日筛选（toggle）；不要破坏默认种子逻辑的竞态。

### 5.4 已知后续（若真机有问题再开模块对话）

- 高度仍偏高 → 只调 compact 参数，勿再拆第四档。  
- README 仍有「日历 / 每日」旧文案，可顺手改成「按日」。  
- **不要**在未验收前正式 `release`。

---

## 6. 给下一任 Agent 的启动指令（可复制）

```text
你在维护「拾旅 TripLedger」。先读本交接文档与根目录 .cursorrules。
约束：不擅自发版；用户说发版 = Gitee Release + 同版本 docker 镜像；Android 用 gradle.properties 的 JDK；遵守 SRP 与行数预算；改完附自检报告。
当前焦点：日常统计「按日」合并已合入代码，优先真机验收与按验收清单修偏差；不要重开日历/每日四档。
模块单开：一次只做一个垂直切片，改完说明影响面，禁止顺手大重构。
```

---

## 7. 快速命令

```powershell
npm run dev                      # 本地 Web
npm run build                    # 前端产物
npm run build:android:debug      # 拾旅 Dev APK（冒烟）
# npm run release && npm run docker:push
# 禁止擅自执行。用户说「发版」时两者都要做，版本号一致。
```
