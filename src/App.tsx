/**
 * @file App.tsx
 * @description 应用根组件。负责登录门闸、当前账本状态、底部 Tab、账单增删改查，以及系统返回键的处理顺序。
 *
 * - 登录门闸：向 PocketBase 刷新会话，且邮箱已验证后才进入主界面，否则停在登录页。
 * - 账本状态：账本列表、当前账本、成员数；切换、离开或解散后落在仍可访问的账本上。
 * - Tab：记一笔、足迹、账本、设置；用 sessionStorage 记住上次页签。
 * - 账单 CRUD：在线写入 PocketBase；断网或超时写入本地 pending，恢复网络后再合并上传。
 * - 返回键优先级：扫码浮层 > 账本多选 > 足迹里的编辑或记一笔 > 行程详情 > 非首页 Tab > 两秒内再按退出。
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent,
} from 'react'
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import {
  createExpense,
  deleteExpense as removeExpense,
  fetchExpenses,
  toExpense,
  updateExpense as saveExpense,
  type ExpenseDraft,
} from './api/expenses'
import {
  appendPendingExpense,
  buildPendingExpense,
  loadPendingExpenses,
  mergeExpensesWithPending,
  removePendingExpense,
  savePendingExpenses,
  toDraftFromPending,
} from './api/pendingExpenses'
import {
  isRequestAborted,
  needsForcedServerConfig,
  pb,
  withTimeout,
} from './api/pocketbase'
import {
  countSpaceMembersFast,
  dissolveSpace,
  ensureDefaultSpace,
  ensureUserSpaces,
  leaveSpace,
  listUserSpaces,
  loadSavedSpaceId,
  saveCurrentSpaceId,
  type SpaceInfo,
} from './api/spaces'
import { deleteTripWithExpenses, ensureTrip, ensureTrips, renameTrip } from './api/trips'
import BottomNav from './components/BottomNav'
import type { TabId } from './components/BottomNav'
import ExpenseForm from './components/ExpenseForm'
import ExpenseList from './components/ExpenseList'
import LedgerPage from './components/LedgerPage'
import Login from './components/Login'
import Settings from './components/Settings'
import Summary from './components/Summary'
import { CurrentSpaceProvider, useCurrentSpace } from './hooks/useCurrentSpace'
import { tryCancelLedgerSelect } from './hooks/ledgerSelectGate'
import { tryCancelScanOverlay } from './hooks/scanOverlayGate'
import { showToast, ToastHost } from './components/Toast'
import TripCovers from './components/TripCovers'
import TripPills from './components/TripPills'
import CenterModal from './components/CenterModal'
import SettlementModal from './components/SettlementModal'
import {
  downloadImportTemplate,
  exportExpensesToExcel,
  parseSpreadsheetFile,
} from './excel'
import { useEmailVerified } from './hooks/useEmailVerified'
import {
  loadCurrentTrip,
  loadSettlementEnabled,
  saveCurrentTrip,
  takeLocalTripNamesForMigration,
} from './storage'
import { CATEGORIES, type Expense } from './types'

/**
 * 账单按日期、时间从新到旧排列，供列表、实时事件和导入结果共用。
 */
function sortExpenses(list: Expense[]): Expense[] {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    // 没有 time 时按空串比较，避免 undefined 参与排序得到 NaN，把同日记录打乱。
    return (a.time || '') < (b.time || '') ? 1 : -1
  })
}

/**
 * 记一笔页当前行程的概览：展示名、笔数、按币种合计。
 */
export type TripOverview = {
  name: string
  count: number
  totals: { currency: string; amount: number }[]
}

/**
 * 行程胶囊用的短标题：去掉结尾的「YYYY年M月」，连续竖线压成空格。
 */
function tripDisplayName(name: string) {
  return (
    name
      .replace(/(\d{4}年\d{1,2}月)$/, '')
      .replace(/\|+/g, ' ')
      .replace(/\s+/g, ' ')
      // 清洗后若变成空串，回退原名，避免胶囊标题空白。
      .trim() || name
  )
}

/**
 * 从当前账本的账单里抽出指定行程的笔数和分币种合计。
 * 没有行程名时返回 null，记一笔页就不渲染概览条。
 */
function buildTripOverview(
  expenses: Expense[],
  tripName: string | null,
): TripOverview | null {
  const trip = tripName?.trim()
  // 空白行程名视为未选择，调用方得到 null 而不是一张 0 笔的空卡片。
  if (!trip) return null
  const list = expenses.filter((expense) => expense.tripName.trim() === trip)
  const byCurrency = new Map<string, number>()
  for (const expense of list) {
    byCurrency.set(
      expense.currency,
      // 该币种第一次出现时 Map 里没有键，从 0 开始累加。
      (byCurrency.get(expense.currency) ?? 0) + expense.amount,
    )
  }
  const totals = [...byCurrency.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => {
      // 人民币固定排在其它币种前面，其余按金额从高到低，国内出行先看本位币。
      if (a.currency === 'CNY') return -1
      if (b.currency === 'CNY') return 1
      return b.amount - a.amount
    })
  return {
    name: tripDisplayName(trip),
    count: list.length,
    totals,
  }
}

/**
 * 记一笔顶栏上的当前账本名。名字来自 CurrentSpaceProvider，不在这里请求。
 */
function CurrentSpaceHint() {
  const { currentSpaceLabel } = useCurrentSpace()
  return (
    <p className="text-[11px] font-light tracking-wide text-[#b0b8c4]">
      当前账本：{currentSpaceLabel}
    </p>
  )
}

/**
 * 记一笔页头：账本名、同步状态、标题，以及行程胶囊或「正在编辑」提示。
 */
function EntryHeader({
  trips,
  currentTrip,
  editingLabel,
  syncing,
  onSelectTrip,
  onCreateTrip,
}: {
  trips: string[]
  currentTrip: string | null
  editingLabel?: string
  syncing?: boolean
  onSelectTrip: (name: string) => void
  onCreateTrip: (name: string) => void
}) {
  return (
    <header className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <CurrentSpaceHint />
        {syncing ? (
          <p className="shrink-0 text-[10px] font-light text-[#c4c4c0]">账单同步中</p>
        ) : null}
      </div>
      <h1 className="font-sans text-3xl font-extralight tracking-wide text-[#37352f]">
        拾旅
      </h1>
      {editingLabel ? (
        <p className="text-sm font-light text-[#9ca3af]">编辑 · {editingLabel}</p>
      ) : (
        <TripPills
          trips={trips}
          value={currentTrip}
          onChange={onSelectTrip}
          onCreateTrip={onCreateTrip}
        />
      )}
    </header>
  )
}

/**
 * 邮箱未验证时的提示条。已验证返回 null，不在顶栏下方留空位。
 */
function VerifyBanner() {
  const verified = useEmailVerified()
  // 已验证就不渲染，避免顶栏和表单之间多出一块空白。
  if (verified) return null
  return (
    <p className="rounded-lg border border-[#e8d9a8]/70 bg-[#f7f1da]/80 px-3 py-2 text-sm font-light text-[#8a7a4a]">
      邮箱未验证，功能可能受限，请前往设置验证。
    </p>
  )
}

/**
 * 行程详情左右滑的分类顺序。空串表示「全部」，其余与 CATEGORIES 一致。
 */
const DETAIL_CATEGORY_VALUES = ['', ...CATEGORIES] as const

/**
 * 足迹里打开的单条行程：分类筛选、左右滑切分类、结算、导出和记一笔入口。
 */
function TripDetail({
  tripName,
  expenses,
  onBack,
  onExport,
  onAdd,
  onEdit,
  onDelete,
}: {
  tripName: string
  expenses: Expense[]
  onBack: () => void
  onExport: () => void
  onAdd: () => void
  onEdit: (id: string) => void
  onDelete: (id: string) => void
}) {
  const [detailCategory, setDetailCategory] = useState<string>('')
  const [swipeResetKey, setSwipeResetKey] = useState(0)
  const [settlementOpen, setSettlementOpen] = useState(false)
  const [settlementEnabled, setSettlementEnabled] = useState(loadSettlementEnabled)
  const categoryTabsRef = useRef<HTMLDivElement>(null)
  const [categoryBar, setCategoryBar] = useState({ left: 0, width: 0 })
  const touchStartRef = useRef<{
    x: number
    y: number
    onCard: boolean
    cardOpen: boolean
  } | null>(null)

  // 依赖 [tripName]：换一条行程时重读本地开关。设置页改完再进详情才能生效，不能只在首次挂载读一次。
  useEffect(() => {
    setSettlementEnabled(loadSettlementEnabled())
  }, [tripName])

  // 依赖 [detailCategory, tripName]：换分类或换行程后，用选中按钮的位置重画下划线。
  // 用 layout effect，是为了在浏览器绘制前量好 offset，避免下划线从 0 跳到目标位置。
  useLayoutEffect(() => {
    const root = categoryTabsRef.current
    // ref 还没挂上就不要量；对 null 读 offset 会抛错，下划线保持初始的 0。
    if (!root) return
    const selected = root.querySelector(
      '[data-category-selected="true"]',
    ) as HTMLElement | null
    // 没有选中项时不把下划线写成 0 宽，保留上一次的位置，等下一次测量。
    if (!selected) return
    setCategoryBar({
      left: selected.offsetLeft,
      width: selected.offsetWidth,
    })
  }, [detailCategory, tripName])

  const filteredList = expenses.filter(
    (expense) => !detailCategory || expense.category === detailCategory,
  )

  function switchCategory(next: string) {
    if (next === detailCategory) return
    setDetailCategory(next)
    // 递增 key 让账单列表重挂载，收起已经滑开的卡片，避免切分类后删除按钮还露着。
    setSwipeResetKey((key) => key + 1)
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    // 少数 WebView 的 changedTouches 是空的，退回 touches。
    // 两个都没有就忽略这次触摸，避免读 clientX 抛错。
    const touch = event.changedTouches[0] ?? event.touches[0]
    if (!touch) return
    const target = event.target as Element | null
    const card = target?.closest?.('[data-expense-card]') as HTMLElement | null
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      onCard: Boolean(card),
      cardOpen: card?.dataset.open === 'true',
    }
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current
    touchStartRef.current = null
    // 没有成对的 touchstart（例如触摸开始于组件外）时无法计算位移。
    if (!start) return

    // 结束事件没有触点时不算滑动。
    const touch = event.changedTouches[0]
    if (!touch) return

    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y
    // 1.5：横向位移必须明显大于纵向，否则当成上下滚动，不切分类。
    if (Math.abs(deltaX) <= Math.abs(deltaY) * 1.5) return
    // 60px：短滑动忽略，防止轻触或微抖切走分类。
    if (Math.abs(deltaX) <= 60) return

    // 卡片未展开时，左右滑留给卡片自己做露出/删除，这里不切分类。
    if (start.onCard && !start.cardOpen) return
    // 卡片已展开时，左滑仍留给卡片收起；只有右滑才切到上一个分类。
    if (start.onCard && start.cardOpen && deltaX < 0) return

    const index = DETAIL_CATEGORY_VALUES.indexOf(
      detailCategory as (typeof DETAIL_CATEGORY_VALUES)[number],
    )
    // indexOf 找不到时是 -1。落回 0（全部），避免从 -1 去加减把分类切飞。
    const currentIndex = index >= 0 ? index : 0

    if (deltaX > 0) {
      if (currentIndex <= 0) return
      switchCategory(DETAIL_CATEGORY_VALUES[currentIndex - 1])
      return
    }

    if (currentIndex >= DETAIL_CATEGORY_VALUES.length - 1) return
    switchCategory(DETAIL_CATEGORY_VALUES[currentIndex + 1])
  }

  return (
    <div
      className="flex min-h-full flex-1 flex-col gap-5 px-6 pb-2"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <header
        // 1.75rem：safe-area 变量缺失时的刘海兜底；0.25rem：顶栏再往下让一点，避免贴住状态栏
        className="sticky top-0 z-40 -mx-6 space-y-2 bg-[#f5f5f4] pb-2"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.25rem)' }}
      >
        <div className="flex items-center justify-between px-4 py-2">
          <button
            type="button"
            aria-label="返回"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/50 text-[#4a5568] transition-colors active:bg-white"
            onClick={onBack}
          >
            <BackChevronIcon />
          </button>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1">
              {settlementEnabled ? (
                <button
                  type="button"
                  className="flex h-11 min-w-11 flex-col items-center justify-center gap-0.5 px-1.5 text-[#7a8a9e] transition-opacity active:opacity-70"
                  onClick={() => setSettlementOpen(true)}
                >
                  <SettleIcon />
                  <span className="text-[10px] font-light leading-none">结算</span>
                </button>
              ) : null}
              <button
                type="button"
                className="flex h-11 min-w-11 flex-col items-center justify-center gap-0.5 px-1.5 text-[#7a8a9e] transition-opacity active:opacity-70"
                onClick={onExport}
              >
                <ExportNavIcon />
                <span className="text-[10px] font-light leading-none">导出</span>
              </button>
            </div>
            <button
              type="button"
              className="rounded-full bg-[#4a5568] px-3.5 py-1.5 text-sm font-light text-white transition-opacity active:opacity-80"
              onClick={onAdd}
            >
              + 记一笔
            </button>
          </div>
        </div>
        <div className="space-y-2 px-6">
          <h2 className="text-xl font-extralight tracking-wide text-[#4a5568]">{tripName}</h2>
          <div
            ref={categoryTabsRef}
            className="scrollbar-hide relative flex gap-4 overflow-x-auto pb-1.5"
          >
            {['全部', ...CATEGORIES].map((category) => {
              const value = category === '全部' ? '' : category
              const selected = detailCategory === value
              return (
                <button
                  key={category}
                  type="button"
                  data-category-selected={selected ? 'true' : 'false'}
                  className={`relative z-[1] min-h-9 shrink-0 pb-1.5 text-sm font-light whitespace-nowrap transition-colors duration-[450ms] ease-in-out ${
                    selected ? 'text-[#4a5568]' : 'text-[#787774]'
                  }`}
                  onClick={() => switchCategory(value)}
                >
                  {category}
                </button>
              )
            })}
            {/* 450ms：下划线和分类文字共用的过渡时长，两条动画才同步。 */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 h-px bg-[#4a5568] transition-all duration-[450ms] ease-in-out"
              style={{
                left: categoryBar.left,
                width: categoryBar.width,
              }}
            />
          </div>
        </div>
      </header>
      {/* 空分类是「全部」，不能当 React key，所以用 all。300px 撑住摘要区，切分类时页面高度不塌。 */}
      <div
        key={detailCategory || 'all'}
        className="detail-fade-in-up flex min-h-[300px] flex-col gap-5"
      >
        <Summary
          tripName={tripName}
          expenses={expenses}
          selectedCategory={detailCategory}
          onSelectCategory={switchCategory}
        />
        {/* 180px：空列表也留出稳定高度，避免「暂无记录」把下方留白顶上来跳动。 */}
        <div className="flex min-h-[180px] flex-col">
          {detailCategory && filteredList.length === 0 ? (
            <p className="text-sm font-light text-[#9ca3af]">该分类下暂无记录</p>
          ) : (
            <>
              <ExpenseList
                expenses={filteredList}
                resetKey={swipeResetKey}
                onEdit={onEdit}
                onDelete={onDelete}
              />
              {filteredList.length > 0 ? (
                <p className="mt-6 mb-12 text-center text-xs text-[#b0b8c4]">
                  没有更多记录了
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>

      <SettlementModal
        open={settlementOpen}
        tripName={tripName}
        expenses={expenses}
        onClose={() => setSettlementOpen(false)}
      />
    </div>
  )
}

function BackChevronIcon() {
  // 描边 1.75：返回键比工具图标的 1.5 略粗，小尺寸上更清楚。
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
    >
      <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function SettleIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M4 7h16" strokeLinecap="round" />
      <path d="M4 12h10" strokeLinecap="round" />
      <path d="M4 17h7" strokeLinecap="round" />
      <circle cx="18" cy="15.5" r="2.5" />
    </svg>
  )
}

function ExportNavIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 4v11" strokeLinecap="round" />
      <path d="M8 11l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 20h14" strokeLinecap="round" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 4v11" strokeLinecap="round" />
      <path d="M8 11l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 20h14" strokeLinecap="round" />
    </svg>
  )
}

function UploadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 20V9" strokeLinecap="round" />
      <path d="M8 13l4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 4h14" strokeLinecap="round" />
    </svg>
  )
}

/**
 * 足迹列表页头：账本名、人数、导出，以及导入弹层（模板下载 / 选文件）。
 */
function FootprintHeader({
  spaceLabel,
  memberCount,
  onExport,
  onImportFile,
}: {
  spaceLabel: string
  memberCount: number
  onExport: () => void
  onImportFile: (file: File) => void
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importOpen, setImportOpen] = useState(false)
  const iconButton =
    'flex h-11 w-11 items-center justify-center text-[#787774] transition-colors duration-300 hover:text-[#4a5568] active:opacity-70'

  return (
    <>
      <header
        // 1.75rem：无刘海安全区时的顶栏兜底；0.5rem：足迹标题比详情页更需要一点呼吸间距
        className="sticky top-0 z-40 -mx-6 space-y-2 bg-[#f5f5f4] px-6 pb-2"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
      >
        <h1 className="font-sans text-2xl font-extralight tracking-wide text-[#37352f]">足迹</h1>
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-light text-[#9ca3af]">
            {spaceLabel || '账本'}
            {memberCount > 0 ? ` · ${memberCount}人` : ''}
          </p>
          <div className="flex shrink-0 items-center">
            <button className={iconButton} type="button" aria-label="导出" onClick={onExport}>
              <DownloadIcon />
            </button>
            <button
              className={iconButton}
              type="button"
              aria-label="导入"
              onClick={() => setImportOpen(true)}
            >
              <UploadIcon />
            </button>
            <input
              ref={fileInputRef}
              className="hidden"
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(event) => {
                // 先清空 input，否则连续选同一个文件不会再次触发 onChange。
                // 没有文件表示用户取消了选择，直接返回。
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                setImportOpen(false)
                onImportFile(file)
              }}
            />
          </div>
        </div>
      </header>

      <CenterModal
        open={importOpen}
        title="导入账单"
        onClose={() => setImportOpen(false)}
        showFooter={false}
      >
        <div className="space-y-4 px-5 pb-5 pt-1">
          <p className="text-xs font-light leading-relaxed text-[#9ca3af]">
            支持 .xlsx 或 .csv 格式，请确保符合模板规范。
          </p>
          <button
            type="button"
            className="w-full rounded-xl border border-[#4a5568]/25 bg-transparent py-2.5 text-center text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
            onClick={() => {
              try {
                downloadImportTemplate()
                showToast('模板已下载')
              } catch (error) {
                // 模板生成或触发下载失败时给出文案，避免未捕获异常打断弹层。非 Error 抛出也要有兜底句。
                showToast(error instanceof Error ? error.message : '模板下载失败')
              }
            }}
          >
            下载导入模板
          </button>
          <button
            type="button"
            className="w-full rounded-xl bg-gradient-to-r from-[#4a5568] to-[#3b4252] py-2.5 text-center text-sm font-light text-white transition-opacity active:opacity-80"
            onClick={() => fileInputRef.current?.click()}
          >
            选择文件并导入
          </button>
          <button
            type="button"
            className="w-full py-2 text-center text-sm font-light text-[#787774]"
            onClick={() => setImportOpen(false)}
          >
            取消
          </button>
        </div>
      </CenterModal>
    </>
  )
}

/**
 * 登录之后的主界面：账本与行程状态、四个 Tab、账单增删改查、离线队列和返回键。
 */
function MainApp({
  onSessionExpired,
  onLogout,
}: {
  onSessionExpired: () => void
  onLogout: () => void
}) {
  const [spaces, setSpaces] = useState<SpaceInfo[]>([])
  const [currentSpaceId, setCurrentSpaceId] = useState<string | null>(null)
  const [spaceMemberCount, setSpaceMemberCount] = useState(0)
  const [spaceReady, setSpaceReady] = useState(false)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [listComposer, setListComposer] = useState(false)
  const [selectedTrip, setSelectedTrip] = useState<string | null>(null)
  const [currentTrip, setCurrentTrip] = useState<string | null>(() => loadCurrentTrip())
  const [savedTrips, setSavedTrips] = useState<string[]>([])
  const [activeTab, setActiveTab] = useState<TabId>(() => {
    try {
      const saved = sessionStorage.getItem('shilv.activeTab')
      if (
        saved === 'entry' ||
        saved === 'list' ||
        saved === 'ledger' ||
        saved === 'settings'
      ) {
        return saved
      }
    } catch {
      // 隐私模式或存储被禁用时 sessionStorage 会抛错。忽略后用默认「记一笔」，不要让读存储失败挡住启动。
    }
    return 'entry'
  })
  const [expensesLoading, setExpensesLoading] = useState(false)
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)
  const selectedTripRef = useRef(selectedTrip)
  const activeTabRef = useRef(activeTab)
  const editingIdRef = useRef(editingId)
  const listComposerRef = useRef(listComposer)
  // 首页上一次按返回的时间戳，用来判断 2000ms 内的第二次按压是否退出。
  const lastBackTimeRef = useRef(0)
  const syncingPendingRef = useRef(false)
  // 返回键监听只在挂载时注册一次，闭包里的 state 会过期，所以每次渲染把最新值写入 ref。
  selectedTripRef.current = selectedTrip
  activeTabRef.current = activeTab
  editingIdRef.current = editingId
  listComposerRef.current = listComposer

  /**
   * history.state 的形状。root 是记一笔首页，tab 是从首页推进去的页，detail 是行程详情，guard 用来接住系统返回。
   */
  type NavState = {
    shilv?: 'root' | 'tab' | 'detail' | 'guard'
    tab?: TabId
    trip?: string
  }

  /**
   * 读取当前历史条目。state 为空时返回 null，调用方再决定要不要补一条 guard。
   */
  function readNavState(): NavState | null {
    return (window.history.state as NavState | null) ?? null
  }

  /**
   * 压一条 guard。系统返回会先弹出它，从而进入 handleAppBack，而不是直接离开 WebView。
   */
  function pushGuard() {
    window.history.pushState({ shilv: 'guard' } satisfies NavState, '')
  }

  /**
   * 回到记一笔时把历史收成 root + guard，避免栈里残留详情页，下一次返回又打开已关掉的行程。
   */
  function resetToRootHistory() {
    window.history.replaceState({ shilv: 'root' } satisfies NavState, '')
    pushGuard()
  }

  /**
   * 统一处理系统返回。优先级固定为：扫码浮层 > 账本多选 > 足迹内编辑或记一笔 > 行程详情 > 非首页 Tab > 两秒内再按退出。
   * 用 ref 读行程和 Tab，因为监听 effect 依赖是空数组，不能闭包挂载当时的 state。
   */
  function handleAppBack() {
    // 优先级 1 扫码浮层：硬件返回只关扫码。随后 pushGuard，补回被消费的历史，下一次返回仍留在应用内。
    if (tryCancelScanOverlay()) {
      pushGuard()
      return
    }

    // 优先级 2 账本多选：返回只退出多选，不切 Tab，也不退出应用。
    if (tryCancelLedgerSelect()) {
      pushGuard()
      return
    }

    // 优先级 3：足迹里正在编辑或记一笔。先回到列表侧，而不是退出应用。
    if (editingIdRef.current || listComposerRef.current) {
      setEditingId(null)
      setListComposer(false)
      setActiveTab('list')
      window.scrollTo({ top: 0 })
      return
    }

    // 优先级 4：正在看某条行程详情。先关详情回到足迹列表。
    if (selectedTripRef.current) {
      setSelectedTrip(null)
      if (readNavState()?.shilv === 'detail') {
        window.history.replaceState({ shilv: 'tab', tab: 'list' } satisfies NavState, '')
      }
      pushGuard()
      window.scrollTo({ top: 0 })
      return
    }

    // 优先级 5：当前不是记一笔首页。先回首页，而不是直接退出。
    if (activeTabRef.current !== 'entry') {
      setActiveTab('entry')
      setEditingId(null)
      resetToRootHistory()
      window.scrollTo({ top: 0 })
      return
    }

    const now = Date.now()
    // 2000ms：两次返回的确认窗口。窗口内再按才退出，超时只提示并重新压一条 guard，防止误触直接退出。
    if (now - lastBackTimeRef.current < 2000) {
      if (Capacitor.isNativePlatform()) {
        void CapApp.exitApp()
      } else {
        window.history.back()
      }
      return
    }

    lastBackTimeRef.current = now
    showToast('再按一次退出拾旅')
    pushGuard()
  }

  // 依赖 []：只在进入主界面时补一次历史。没有 shilv 标记就写成 root；栈顶不是 guard 再压一条，让第一次返回落到我们的处理函数。
  useEffect(() => {
    if (!readNavState()?.shilv) {
      window.history.replaceState({ shilv: 'root' } satisfies NavState, '')
    }
    if (readNavState()?.shilv !== 'guard') {
      pushGuard()
    }
  }, [])

  // 依赖 []：监听器只绑一次，最新状态靠上面的 ref。浏览器没有 Capacitor 返回键，改听 popstate。
  useEffect(() => {
    // 原生壳会在 WebView 退出前拦截返回键/手势，所以这里走 Capacitor，而不是 popstate。
    if (Capacitor.isNativePlatform()) {
      let removed = false
      let handle: { remove: () => Promise<void> } | undefined
      void CapApp.addListener('backButton', () => {
        handleAppBack()
      }).then((listener) => {
        // removed 为真说明卸载已经发生、listener 才注册完，必须立刻 remove，否则离开页面后仍会收到返回键。
        if (removed) {
          void listener.remove()
          return
        }
        handle = listener
      })
      return () => {
        removed = true
        void handle?.remove()
      }
    }

    function handlePopState() {
      handleAppBack()
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    // 依赖 []：键盘只跟视口和焦点有关，不随账本或账单重绑。
    const viewport = window.visualViewport

    function syncKeyboard() {
      // 没有 visualViewport（部分桌面浏览器）时退回 innerHeight，避免高度是 undefined。
      const height = window.visualViewport?.height ?? window.innerHeight
      // 0.85：视口高度降到屏高 85% 以下，视为键盘把页面顶起来了。
      const shrunk = height < window.innerHeight * 0.85
      const active = document.activeElement
      const typing =
        active instanceof HTMLElement &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.isContentEditable)
      // 0.95：正在输入且视口只略收缩也算键盘打开。部分 WebView 缩不到 85%，单靠上一行会漏。
      setIsKeyboardOpen(shrunk || (typing && height < window.innerHeight * 0.95))
    }

    function onFocusIn() {
      // 50ms：等焦点引起的视口动画落稳再量高度，避免读到过渡中的中间值。
      window.setTimeout(syncKeyboard, 50)
    }

    syncKeyboard()
    viewport?.addEventListener('resize', syncKeyboard)
    window.addEventListener('focusin', onFocusIn)
    window.addEventListener('focusout', onFocusIn)
    return () => {
      viewport?.removeEventListener('resize', syncKeyboard)
      window.removeEventListener('focusin', onFocusIn)
      window.removeEventListener('focusout', onFocusIn)
    }
  }, [])

  // 重试计数。放进下面两个 effect 的依赖里，点「重试」才会重新请求，而不是只清掉错误文案。
  const [bootNonce, setBootNonce] = useState(0)

  // 依赖 [bootNonce, onSessionExpired]：重试递增 bootNonce 会重跑；会话失效回调变了也要重绑。
  // record 为空时 id/email 用空串，按未登录处理，避免对 undefined 去拉账本。
  useEffect(() => {
    const userId = String(pb.authStore.record?.id ?? '')
    const email = String(pb.authStore.record?.email ?? '')
    let cancelled = false

    async function bootSpaces() {
      if (!userId) {
        setLoadError('未登录')
        setSpaceReady(false)
        setLoading(false)
        return
      }
      setLoading(true)
      setLoadError('')
      setSpaceReady(false)
      try {
        const displayName = String(pb.authStore.record?.name ?? '').trim()
        // 无昵称时用邮箱前缀，再没有则用「我」，保证建默认账本时有显示名。
        // 12000ms：账本初始化的超时上限，弱网不再一直停在「同步中」。
        const list = await withTimeout(
          ensureUserSpaces(userId, displayName || email.split('@')[0] || '我'),
          12000,
          '账本初始化超时',
        )
        if (cancelled) return
        setSpaces(list)
        const saved = loadSavedSpaceId()
        // 上次记住的账本已不在列表里时用第一个；一个都没有则为 null，下面提示重试而不是崩溃。
        const initial =
          list.find((item) => item.id === saved)?.id ?? list[0]?.id ?? null
        setCurrentSpaceId(initial)
        saveCurrentSpaceId(initial)
        if (!initial) {
          setSpaceReady(false)
          setLoadError('暂无账本，请重试或重新登录')
          setLoading(false)
          return
        }
        setSpaceReady(true)
        // 账本列表一就绪就结束整页 loading，账单改由后面的 effect 在后台拉，避免干等。
        setLoading(false)
      } catch (error) {
        // cancelled：重试或卸载后的过期响应直接丢掉，防止旧账本写回。
        // 请求被主动中止时不当成网络故障。非 Error 抛出也要有兜底句，避免提示空白。
        if (cancelled) return
        const message = isRequestAborted(error)
          ? '同步被中断，请重试'
          : error instanceof Error
            ? error.message
            : '群组初始化失败'
        // 这些文案和 401 表示会话已失效：去登录门闸，不要把 401 显示成普通加载失败。
        if (/登录已失效|重新登录|valid record authorization|unauthorized|401/i.test(message)) {
          onSessionExpired()
          return
        }
        setSpaceReady(false)
        setLoadError(message)
        setLoading(false)
      }
    }

    void bootSpaces()
    return () => {
      // 标记作废，防止这个 effect 的在途请求在重试之后落地。
      cancelled = true
    }
  }, [bootNonce, onSessionExpired])

  // 依赖 [activeTab]：只在页签变化时记住，刷新或从登录页回来能恢复上次的 Tab。
  useEffect(() => {
    try {
      sessionStorage.setItem('shilv.activeTab', activeTab)
    } catch {
      // 写入失败（配额、隐私模式）不影响切页，下次进入再回退默认 Tab。
    }
  }, [activeTab])

  // 依赖 [currentSpaceId]：只有换账本才重数成员。没有账本时人数归零，标题不显示「N人」。
  useEffect(() => {
    if (!currentSpaceId) {
      setSpaceMemberCount(0)
      return
    }
    let cancelled = false
    void countSpaceMembersFast(currentSpaceId)
      .then((count) => {
        if (!cancelled) setSpaceMemberCount(count)
      })
      .catch(() => {
        // 人数接口失败不挡住足迹页，按 0 隐藏「N人」。cancelled 时不再写入，避免快速切账本把旧人数套到新账本上。
        if (!cancelled) setSpaceMemberCount(0)
      })
    return () => {
      // 账本已切换或组件卸载，丢弃还没回来的人数。
      cancelled = true
    }
  }, [currentSpaceId])

  // 依赖 [currentSpaceId, spaceReady, bootNonce, onSessionExpired]：换账本、账本刚就绪、手动重试或会话回调变化时重拉账单并重订订阅。
  // spaceReady 为 false 时直接返回，避免账本初始化还没完成就请求 expenses。
  useEffect(() => {
    if (!currentSpaceId || !spaceReady) return

    const spaceId = currentSpaceId
    let cancelled = false
    let unsubExpenses: (() => void) | undefined
    let unsubTrips: (() => void) | undefined

    async function load() {
      // 软加载：只亮「账单同步中」，不要把整页打回「同步中」，否则切账本时主界面会闪掉。
      setExpensesLoading(true)
      setLoadError('')
      setSavedTrips([])
      try {
        const localTrips = takeLocalTripNamesForMigration()
        // 15000ms：首屏账单拉取的超时上限，比账本初始化更宽，因为列表可能更大。
        const list = await withTimeout(
          fetchExpenses(spaceId),
          15000,
          '账单同步超时',
        )
        if (cancelled) return
        // 服务端列表会盖掉内存状态，必须再并上这个账本的 pending，否则离线暂存一刷新就没了。
        setExpenses(sortExpenses(mergeExpensesWithPending(list, spaceId)))
        // 重拉后关掉行程详情。上一个账本的行程在新账本里可能不存在，不能沿用；历史若停在 detail 也收成足迹 Tab。
        setSelectedTrip(null)
        if (readNavState()?.shilv === 'detail') {
          window.history.replaceState({ shilv: 'tab', tab: 'list' } satisfies NavState, '')
        }
        setExpensesLoading(false)
        setLoading(false)

        const expenseTrips = list
          .map((expense) => expense.tripName.trim())
          .filter(Boolean)
        const seed = [...new Set([...localTrips, ...expenseTrips])]
        if (seed.length === 0) {
          setSavedTrips([])
        } else {
          try {
            const trips = await ensureTrips(seed, spaceId)
            if (!cancelled) setSavedTrips(trips)
          } catch {
            // 服务端补齐行程失败时仍用本地名称，胶囊不空白，也不把整页打成加载失败。
            if (!cancelled) setSavedTrips(seed)
          }
        }

        // 首屏列表画完再订实时。WebView 上订阅和首拉抢连接时，首屏容易超时。
        // 账单和行程分两张表：空行程没有 expense，只订账单表看不到新建的空行程。
        void pb
          .collection('expenses')
          .subscribe(
            '*',
            (event) => {
              // 订阅 filter 失效时，再按 record.space 丢掉别的账本，避免账单串台。space 为空的旧记录仍放行。
              const recordSpace = String(event.record.space ?? '')
              if (recordSpace && recordSpace !== spaceId) return
              setExpenses((current) => {
                if (event.action === 'create') {
                  const created = toExpense(event.record)
                  // 自己刚创建的实时事件可能还没带昵称。record 为空时 selfId 用空串，就不会误填别人的名字。
                  const selfId = String(pb.authStore.record?.id ?? '')
                  const withName =
                    !created.createdByName && created.createdById === selfId
                      ? {
                          ...created,
                          createdByName: String(pb.authStore.record?.name ?? '').trim(),
                        }
                      : created
                  // 本地插入和实时 create 可能是同一条。已存在就别再追加，避免列表出现两条一样的账单。
                  const next = current.some((item) => item.id === withName.id)
                    ? current
                    : [...current, withName]
                  return sortExpenses(next)
                }
                if (event.action === 'update') {
                  const updated = toExpense(event.record)
                  return sortExpenses(
                    current.map((item) => {
                      if (item.id !== updated.id) return item
                      return {
                        ...updated,
                        // 更新事件若没带回创建者，保留列表里已有的，避免编辑一次作者被清空。
                        createdByName: updated.createdByName || item.createdByName,
                        createdById: updated.createdById || item.createdById,
                      }
                    }),
                  )
                }
                if (event.action === 'delete') {
                  return current.filter((item) => item.id !== event.record.id)
                }
                return current
              })
            },
            { filter: `space = "${spaceId}"` },
          )
          .then((fn) => {
            // 切换账本发生在 subscribe resolve 之前时，立刻退订，不能把旧账本的订阅留在新账本上。
            if (cancelled) fn()
            else unsubExpenses = fn
          })
          // 实时订阅失败不影响已经拉到的列表，下次进入该账本会再订。
          .catch(() => {})

        void pb
          .collection('trips')
          .subscribe(
            '*',
            (event) => {
              // 行程订阅同样再滤一层 space。名字为空的事件丢掉，避免胶囊里出现空白行程。
              const recordSpace = String(event.record.space ?? '').trim()
              if (recordSpace && recordSpace !== spaceId) return
              const name = String(event.record.name ?? '').trim()
              if (!name) return
              setSavedTrips((current) => {
                if (event.action === 'delete') {
                  return current.filter((item) => item !== name)
                }
                if (current.includes(name)) return current
                return [...current, name].sort((a, b) => a.localeCompare(b, 'zh'))
              })
            },
            { filter: `space = "${spaceId}"` },
          )
          .then((fn) => {
            // 与账单订阅相同：清理时若订阅才连上，马上退订，防止两个账本的行程事件叠在一起。
            if (cancelled) fn()
            else unsubTrips = fn
          })
          // 行程实时失败时保留这次 ensureTrips 得到的名称，不打断足迹页。
          .catch(() => {})
      } catch (error) {
        // 过期请求丢弃。中止与非 Error 抛出都要变成可读文案，不能把异常对象直接显示出来。
        if (cancelled) return
        const message = isRequestAborted(error)
          ? '同步被中断，请重试'
          : error instanceof Error
            ? error.message
            : '加载失败'
        // 拉账单时发现登录失效，走同一套门闸，不要留在半登录的主界面。
        if (/登录已失效|重新登录|valid record authorization|unauthorized|401/i.test(message)) {
          onSessionExpired()
          return
        }
        setLoadError(message)
        setExpensesLoading(false)
        setLoading(false)
      }
    }

    void load()
    return () => {
      // 换账本或卸载时作废本次加载，并退订。可选调用是因为订阅可能还没 resolve。
      cancelled = true
      unsubExpenses?.()
      unsubTrips?.()
    }
  }, [currentSpaceId, spaceReady, bootNonce, onSessionExpired])

  /**
   * 行程胶囊和封面的数据源。按该行程最近一笔日期从新到旧；没有账单的行程用哨兵日期排到后面。
   * 依赖 [expenses, savedTrips]：账单或服务端行程名变化才重算。
   */
  const tripChoices = useMemo(() => {
    const dates = new Map<string, string[]>()
    for (const expense of expenses) {
      const name = expense.tripName.trim()
      if (!name) continue
      const list = dates.get(name) ?? []
      list.push(expense.date)
      dates.set(name, list)
    }
    for (const name of savedTrips) {
      if (!dates.has(name)) dates.set(name, [])
    }
    function latestOf(name: string) {
      return (dates.get(name) ?? []).reduce((latest, date) => (date > latest ? date : latest), '')
    }
    return [...dates.keys()]
      .sort(
        (a, b) =>
          // 9999-99-99：没有账单日期时的哨兵。降序比较里它更小，空行程会排在有日期的行程之后。
          (latestOf(b) || '9999-99-99').localeCompare(latestOf(a) || '9999-99-99') ||
          a.localeCompare(b, 'zh'),
      )
      .map((name) => ({ name, dates: dates.get(name) ?? [] }))
  }, [expenses, savedTrips])

  /**
   * 当前打开的行程详情只看这一条行程。trim 后全等，避免首尾空格把同一行程拆开或串进别的行程。
   * 依赖 [expenses, selectedTrip]：账单或所选行程变化才重滤。
   */
  const listedExpenses = useMemo(() => {
    if (!selectedTrip) return []
    return expenses.filter((expense) => expense.tripName.trim() === selectedTrip)
  }, [expenses, selectedTrip])

  /**
   * 写入当前账本 id，并记住到本地。账单重拉交给依赖 currentSpaceId 的 effect。
   */
  const chooseSpace = useCallback((id: string) => {
    setCurrentSpaceId(id)
    saveCurrentSpaceId(id)
  }, [])

  /**
   * 用户主动换账本。空白 id 或点中当前账本时直接返回，避免无意义的重载。
   */
  const switchSpace = useCallback(
    (id: string) => {
      const next = id.trim()
      if (!next || next === currentSpaceId) return
      // 这里只改账本 id。账单和行程由 currentSpaceId 的 effect 重拉，避免同一轮再打一遍 PocketBase。
      chooseSpace(next)
    },
    [chooseSpace, currentSpaceId],
  )

  /**
   * 记一笔页选中的行程。空白名称当成未选择，避免把空 tripName 写进账单。
   */
  function chooseTrip(name: string | null) {
    // trim 后为空则存 null，表单和本地存储都按「未选行程」处理。
    const next = name?.trim() || null
    setCurrentTrip(next)
    saveCurrentTrip(next)
  }

  /**
   * 在当前账本下确保一条行程存在。没有账本时只提示，不发请求。
   */
  async function handleCreateTrip(name: string) {
    if (!currentSpaceId) {
      showToast('请先选择账本')
      return
    }
    try {
      const saved = await ensureTrip(name, currentSpaceId)
      if (!saved) return
      setSavedTrips((current) =>
        current.includes(saved) ? current : [saved, ...current.filter((item) => item !== saved)],
      )
    } catch (error) {
      // 创建失败只提示，不把异常抛进渲染。非 Error 抛出时也要有一句可读文案。
      showToast(error instanceof Error ? error.message : '创建行程失败')
    }
  }

  /**
   * 重命名当前账本里的行程，并同步内存中的行程名和账单上的 tripName。
   * 没有账本时抛错，让确认框能停住，而不是静默成功。
   */
  async function handleRenameTrip(oldName: string, newName: string) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      throw new Error('请先选择群组')
    }
    const next = await renameTrip(oldName, newName, currentSpaceId)
    setSavedTrips((current) => {
      const without = current.filter((item) => item !== oldName && item !== next)
      return [next, ...without]
    })
    setExpenses((current) =>
      current.map((expense) =>
        expense.tripName.trim() === oldName ? { ...expense, tripName: next } : expense,
      ),
    )
    if (currentTrip === oldName) chooseTrip(next)
    if (selectedTrip === oldName) setSelectedTrip(next)
  }

  /**
   * 删除当前账本中的行程及其账单，并清掉本地列表。若正打开这条详情，把历史从 detail 收回足迹 Tab。
   */
  async function handleDeleteTrip(name: string) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      throw new Error('请先选择群组')
    }
    await deleteTripWithExpenses(name, currentSpaceId)
    setSavedTrips((current) => current.filter((item) => item !== name))
    setExpenses((current) => current.filter((expense) => expense.tripName.trim() !== name))
    if (currentTrip === name) chooseTrip(null)
    if (selectedTrip === name) {
      setSelectedTrip(null)
      if (readNavState()?.shilv === 'detail') {
        window.history.replaceState({ shilv: 'tab', tab: 'list' } satisfies NavState, '')
        pushGuard()
      }
    }
  }

  /**
   * 在线保存走不通时，把草稿放进本地 pending 并立刻插进列表，返回 true 表示界面可以当「已收下」。
   */
  function stashExpenseLocally(draft: ExpenseDraft, spaceId: string): boolean {
    const selfId = String(pb.authStore.record?.id ?? '')
    // record 为空或没有昵称时作者显示「我」，避免暂存账单的创建者是空白。
    const selfName =
      String(pb.authStore.record?.name ?? '').trim() || '我'
    const pending = buildPendingExpense(draft, spaceId, {
      id: selfId,
      name: selfName,
    })
    appendPendingExpense(pending)
    setExpenses((current) =>
      sortExpenses([
        pending,
        ...current.filter((item) => item.id !== pending.id),
      ]),
    )
    if (draft.tripName.trim()) {
      setSavedTrips((current) => {
        const name = draft.tripName.trim()
        return current.includes(name) ? current : [name, ...current]
      })
    }
    showToast('当前无网络，已暂存至本地')
    return true
  }

  /**
   * 新增账单。明确离线时直接暂存；在线则先确保行程再创建。失败且不是登录失效时同样暂存。
   * 返回 false 表示没有收下（未选账本或登录已失效），调用方不要清空表单。
   */
  async function addExpense(draft: ExpenseDraft): Promise<boolean> {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      return false
    }
    const spaceId = currentSpaceId

    // 没有 navigator 的环境不走离线短路。明确离线则跳过 PocketBase，避免白等超时。
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return stashExpenseLocally(draft, spaceId)
    }

    try {
      if (draft.tripName.trim()) {
        // 8000ms：写账单前的附属请求，短于保存本身，避免行程接口挂死拖住整次提交。
        await withTimeout(ensureTrip(draft.tripName, spaceId), 8000, '创建行程超时')
      }
      // 12000ms：单笔保存的超时上限。超时会掉进下面的 catch，转本地暂存。
      const created = await withTimeout(
        createExpense(draft, spaceId),
        12000,
        '保存超时',
      )
      setExpenses((current) =>
        sortExpenses([...current.filter((item) => item.id !== created.id), created]),
      )
      showToast('添加成功')
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error ?? '')
      if (/登录已失效|重新登录|valid record authorization|unauthorized|401/i.test(message)) {
        // 登录失效不能塞进本地冒充成功，返回 false 让表单留着，并回到登录门闸。
        onSessionExpired()
        return false
      }
      // 登录失效已在上面返回。走到这里的是超时、断网或弱网，先落本地，避免刚填的账单丢失。
      return stashExpenseLocally(draft, spaceId)
    }
  }

  /**
   * 把本地 pending 逐笔补传到对应账本。单笔失败留在队列，不中断其余笔。
   */
  async function syncPendingExpenses() {
    // 仍离线或还没有合法会话时不上传，等 online 或下次账本就绪再试。
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    if (!pb.authStore.isValid) return
    // 防止 online 事件和 effect 同时进入，把同一批 pending 上传两次。
    if (syncingPendingRef.current) return

    const pending = loadPendingExpenses()
    if (pending.length === 0) return

    syncingPendingRef.current = true
    try {
      const remaining: typeof pending = []
      let uploaded = 0
      for (const item of pending) {
        try {
          if (item.tripName.trim()) {
            // 8000ms：补传前确保行程还在，超时则这笔留在 remaining。
            await withTimeout(ensureTrip(item.tripName, item.spaceId), 8000, '创建行程超时')
          }
          // 12000ms：单笔补传超时。超时算失败，留在队列里下次再试。
          await withTimeout(
            createExpense(toDraftFromPending(item), item.spaceId),
            12000,
            '同步超时',
          )
          removePendingExpense(item.id)
          uploaded += 1
        } catch {
          // 单笔失败（超时、校验、网络）留在 remaining，继续后面的 pending，不整批中断。
          remaining.push(item)
        }
      }

      savePendingExpenses(remaining)
      if (uploaded === 0) return

      if (currentSpaceId) {
        try {
          // 15000ms：补传成功后重拉，用服务端结果替换内存，再并上仍未传完的 pending。
          const list = await withTimeout(
            fetchExpenses(currentSpaceId),
            15000,
            '账单同步超时',
          )
          setExpenses(sortExpenses(mergeExpensesWithPending(list, currentSpaceId)))
        } catch {
          // 重拉失败时，用内存里已非 pending 的记录再并一次本地队列，避免刚传上去的仍显示成暂存，或把剩余暂存弄丢。
          setExpenses((current) =>
            sortExpenses(
              mergeExpensesWithPending(
                current.filter((item) => !item.isPending),
                currentSpaceId,
              ),
            ),
          )
        }
      }

      if (remaining.length === 0) {
        showToast('离线账单已同步')
      } else {
        showToast(`已同步 ${uploaded} 笔，剩余 ${remaining.length} 笔待重试`)
      }
    } finally {
      // 无论成功、部分失败还是中途返回，都放开锁，否则以后的 online 事件再也补传不了。
      syncingPendingRef.current = false
    }
  }

  // 依赖 [spaceReady, currentSpaceId]：账本就绪或切换后，若在线且已有 pending，立刻补传。
  // 不把 syncPendingExpenses 放进依赖：它每次渲染都是新函数，放进去会反复上传。
  useEffect(() => {
    function handleOnline() {
      void syncPendingExpenses()
    }
    window.addEventListener('online', handleOnline)
    if (spaceReady && navigator.onLine && loadPendingExpenses().length > 0) {
      void syncPendingExpenses()
    }
    return () => window.removeEventListener('online', handleOnline)
  }, [spaceReady, currentSpaceId])

  /**
   * 更新一条账单。local_ 前缀是离线暂存，只改本地队列；其余走 PocketBase 更新。
   */
  async function updateExpenseRecord(id: string, draft: ExpenseDraft) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      return
    }
    // local_ 在服务端不存在，打更新接口一定会失败，所以只改本地队列。
    if (id.startsWith('local_')) {
      const existing = loadPendingExpenses().find((item) => item.id === id)
      if (!existing) {
        // 队列里已经没有这条（被别的同步清掉）时停止，避免写出一条孤儿编辑。
        showToast('本地暂存已失效')
        return
      }
      const next = {
        ...existing,
        ...draft,
        id: existing.id,
        spaceId: existing.spaceId,
        isPending: true as const,
        createdById: existing.createdById,
        createdByName: existing.createdByName,
        created: existing.created,
      }
      savePendingExpenses(
        loadPendingExpenses().map((item) => (item.id === id ? next : item)),
      )
      setExpenses((current) =>
        sortExpenses(current.map((expense) => (expense.id === id ? next : expense))),
      )
      setEditingId(null)
      setListComposer(false)
      const trip = next.tripName.trim()
      if (trip) setSelectedTrip(trip)
      setActiveTab('list')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      showToast('已更新本地暂存')
      return
    }
    try {
      const updated = await saveExpense(id, draft, currentSpaceId)
      setExpenses((current) =>
        sortExpenses(current.map((expense) => (expense.id === id ? updated : expense))),
      )
      setEditingId(null)
      setListComposer(false)
      const trip = updated.tripName.trim()
      if (trip) setSelectedTrip(trip)
      setActiveTab('list')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      showToast('已保存修改')
    } catch (error) {
      // 更新失败留在编辑页，只提示。非 Error 抛出时也要有文案，避免 toast 空白。
      showToast(error instanceof Error ? error.message : '更新失败')
    }
  }

  /**
   * 删除一条账单。离线暂存只删本地队列；在线记录删服务端成功后再从列表移除。
   */
  async function deleteExpenseRecord(id: string) {
    // 与更新相同：local_ 没有服务端记录，只删本地，失败也不会留下脏的远程数据。
    if (id.startsWith('local_')) {
      removePendingExpense(id)
      setExpenses((current) => current.filter((expense) => expense.id !== id))
      if (editingId === id) setEditingId(null)
      return
    }
    try {
      await removeExpense(id)
      setExpenses((current) => current.filter((expense) => expense.id !== id))
      if (editingId === id) setEditingId(null)
    } catch (error) {
      // 删除失败时列表保留该条，避免界面已经消失、服务端还在。非 Error 同样给兜底文案。
      showToast(error instanceof Error ? error.message : '删除失败')
    }
  }

  /**
   * 从详情进入编辑。若账单带行程名，先把详情行程对齐到它，返回时还能回到同一条行程。
   */
  function handleEdit(id: string) {
    const expense = expenses.find((item) => item.id === id)
    if (expense?.tripName.trim()) {
      setSelectedTrip(expense.tripName.trim())
    }
    setListComposer(false)
    setEditingId(id)
    setActiveTab('list')
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  /** 在当前打开的行程里记一笔。没有选中行程时直接返回，避免写出空行程账单。 */
  function handleAddToTrip() {
    if (!selectedTrip) return
    setEditingId(null)
    chooseTrip(selectedTrip)
    setListComposer(true)
    setActiveTab('list')
    window.scrollTo({ top: 0 })
  }

  /** 取消足迹里的编辑或记一笔，回到列表，不改账单。 */
  function handleCancelListForm() {
    setEditingId(null)
    setListComposer(false)
    setActiveTab('list')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /**
   * 足迹里的新增。addExpense 返回 false（没选账本或登录失效）时留在表单，不切回列表。
   */
  async function handleListAddExpense(draft: ExpenseDraft) {
    const ok = await addExpense(draft)
    if (!ok) return
    setListComposer(false)
    setActiveTab('list')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** 导出给定账单。用户取消系统分享框时静默返回。 */
  async function handleExportExcel(list: Expense[]) {
    try {
      await exportExpensesToExcel(list)
      showToast('导出完成')
    } catch (error) {
      const message = error instanceof Error ? error.message : '导出失败'
      // 用户关掉分享/保存框时错误信息带 cancel 或 abort，这不是导出失败，不弹错误。
      if (/cancel|abort|canceled|cancelled/i.test(message)) return
      showToast(message)
    }
  }

  /**
   * 把表格导入当前账本：先确保行程，再逐笔创建。没有账本时不解析文件。
   */
  function handleImportFile(file: File) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      return
    }
    const spaceId = currentSpaceId
    // 不阻塞点击处理；解析和 PocketBase 写入都在异步里，失败由 catch 提示，避免未处理的 rejection。
    void (async () => {
      try {
        const { drafts, skipped } = await parseSpreadsheetFile(file)
        if (drafts.length === 0) {
          showToast(
            skipped > 0
              ? `成功导入 0 笔，跳过 ${skipped} 笔无效数据`
              : '未解析到有效数据',
          )
          return
        }

        const tripNames = [
          ...new Set(drafts.map((draft) => draft.tripName.trim()).filter(Boolean)),
        ]
        const ensured = await ensureTrips(tripNames, spaceId)
        setSavedTrips((current) => {
          const merged = new Set([...current, ...ensured, ...tripNames])
          return [...merged]
        })

        const created = await Promise.all(
          drafts.map((draft) => createExpense(draft, spaceId)),
        )
        setExpenses((prev) => sortExpenses([...prev, ...created]))
        showToast(`成功导入 ${created.length} 笔，跳过 ${skipped} 笔无效数据`)
      } catch (error) {
        // 解析或批量创建抛错时只提示，不把异常抛到渲染树。非 Error 抛出用兜底文案。
        showToast(error instanceof Error ? error.message : '导入失败')
      }
    })()
  }

  /**
   * 底栏切 Tab。离开足迹时收起编辑和行程详情，并按 root / tab / detail 改写历史，让返回键和底栏一致。
   */
  function handleTabChange(tab: TabId) {
    if (tab !== 'list') {
      setEditingId(null)
      setListComposer(false)
    }

    if (selectedTrip && tab !== 'list') {
      setSelectedTrip(null)
      if (readNavState()?.shilv === 'detail') {
        window.history.replaceState(
          tab === 'entry' ? { shilv: 'root' } : { shilv: 'tab', tab },
          '',
        )
      }
    }

    const prev = activeTab
    setActiveTab(tab)

    if (tab === 'entry') {
      if (readNavState()?.shilv === 'tab' || readNavState()?.shilv === 'guard') {
        window.history.replaceState({ shilv: 'root' } satisfies NavState, '')
      }
      pushGuard()
    } else if (prev === 'entry') {
      window.history.pushState({ shilv: 'tab', tab } satisfies NavState, '')
    } else if (readNavState()?.shilv !== 'detail') {
      window.history.replaceState({ shilv: 'tab', tab } satisfies NavState, '')
    }

    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** 打开行程详情，并压一条 detail 历史，使系统返回能先关掉详情。 */
  function openTrip(tripName: string) {
    setEditingId(null)
    setListComposer(false)
    setSelectedTrip(tripName)
    window.history.pushState({ shilv: 'detail', trip: tripName } satisfies NavState, '')
    window.scrollTo({ top: 0 })
  }

  /** 关闭行程详情。若历史停在 detail，收成足迹 Tab 再压 guard，避免返回键把详情又弹回来。 */
  function closeTrip() {
    setEditingId(null)
    setListComposer(false)
    setSelectedTrip(null)
    if (readNavState()?.shilv === 'detail') {
      window.history.replaceState({ shilv: 'tab', tab: 'list' } satisfies NavState, '')
      pushGuard()
    }
    window.scrollTo({ top: 0 })
  }

  /**
   * 退出登录：退订账单和行程的实时通道，清掉本地会话，并通知外层门闸。
   */
  function handleLogout() {
    void pb.collection('expenses').unsubscribe('*')
    void pb.collection('trips').unsubscribe('*')
    pb.authStore.clear()
    // 必须显式通知外层 App。切换 PocketBase 地址后，authStore.onChange 可能还绑在旧客户端上，清会话不一定触发它。
    onLogout()
  }

  /**
   * 按用户重新拉账本、人数和账单。preferredSpaceId 优先，其次当前账本，再其次列表第一本。
   */
  async function refreshUserData(preferredSpaceId?: string | null) {
    const userId = String(pb.authStore.record?.id ?? '')
    if (!userId) throw new Error('未登录')

    // 普通刷新不走 ensureUserSpaces 的回收：那会扫描全部账本，拖慢启动和同步。这里只 list。
    const list = await listUserSpaces(userId)
    setSpaces(list)

    // 空白的优先 id 当成没指定，继续用当前账本，避免 trim 出空串后匹配失败把用户甩到第一本。
    const preferred = preferredSpaceId?.trim() || ''
    const nextSpaceId =
      (preferred && list.find((item) => item.id === preferred)?.id) ||
      (currentSpaceId && list.find((item) => item.id === currentSpaceId)?.id) ||
      list[0]?.id ||
      null

    // 一本账本都没有时清空账单和人数，避免还显示上一本已经无权访问的数据。
    if (!nextSpaceId) {
      setCurrentSpaceId(null)
      saveCurrentSpaceId(null)
      setSpaceMemberCount(0)
      setExpenses([])
      return
    }

    if (nextSpaceId !== currentSpaceId) {
      chooseSpace(nextSpaceId)
    }

    // 人数和账单互不依赖，并行请求，缩短刷新等待。
    const [memberCount, expenseList] = await Promise.all([
      countSpaceMembersFast(nextSpaceId),
      fetchExpenses(nextSpaceId),
    ])
    setSpaceMemberCount(memberCount)
    setExpenses(sortExpenses(expenseList))

    const expenseTrips = expenseList.map((expense) => expense.tripName.trim()).filter(Boolean)
    try {
      setSavedTrips(await ensureTrips(expenseTrips, nextSpaceId))
    } catch {
      // 行程记录写失败时，用账单里的行程名去重兜底，足迹封面仍能列出来。
      setSavedTrips([...new Set(expenseTrips)])
    }
  }

  /**
   * 加入账本后优先整页刷新。刷新失败时至少把这块账本插进本地列表并切过去。
   */
  const handleSpaceJoined = useCallback(
    async (space: SpaceInfo) => {
      try {
        await refreshUserData(space.id)
      } catch {
        // 全量刷新失败时，至少把刚加入的账本放进列表并切过去，避免界面仍停在旧账本。
        setSpaces((current) => {
          const next = current.some((item) => item.id === space.id)
            ? current.map((item) => (item.id === space.id ? { ...item, ...space } : item))
            : [...current, space]
          return next
        })
        chooseSpace(space.id)
      }
    },
    [chooseSpace],
  )

  /**
   * 离开或解散之后，从仍属于自己的账本里挑下一本；一本不剩就建默认账本。
   */
  const afterSpaceRemoved = useCallback(
    async (removedSpaceId: string) => {
      const userId = String(pb.authStore.record?.id ?? '')
      if (!userId) throw new Error('未登录')

      // 离开或解散后禁止再调 ensureUserSpaces：回收逻辑会把刚退出的账本又加回来。
      let list = (await listUserSpaces(userId)).filter((item) => item.id !== removedSpaceId)
      // 最后一本也离开了就必须有默认账本，否则没有 spaceId，账单页无法继续用。
      if (list.length === 0) {
        const created = await ensureDefaultSpace(userId)
        list = [created]
      }

      setSpaces(list)
      const nextId = list[0]?.id || null
      if (!nextId) {
        setCurrentSpaceId(null)
        saveCurrentSpaceId(null)
        setSpaceMemberCount(0)
        setExpenses([])
        return
      }
      chooseSpace(nextId)
      // 切到剩余账本时，人数和账单一起拉，避免标题人数和列表不是同一本。
      const [memberCount, expenseList] = await Promise.all([
        countSpaceMembersFast(nextId),
        fetchExpenses(nextId),
      ])
      setSpaceMemberCount(memberCount)
      setExpenses(sortExpenses(expenseList))
    },
    [chooseSpace],
  )

  /** 退出账本成员关系，再按 afterSpaceRemoved 落到剩余账本。 */
  const handleLeaveSpace = useCallback(
    async (space: SpaceInfo) => {
      const userId = String(pb.authStore.record?.id ?? '')
      if (!userId) throw new Error('未登录')
      await leaveSpace(space, userId)
      await afterSpaceRemoved(space.id)
    },
    [afterSpaceRemoved],
  )

  /** 解散账本（创建者），再按 afterSpaceRemoved 落到剩余账本。 */
  const handleDissolveSpace = useCallback(
    async (space: SpaceInfo) => {
      const userId = String(pb.authStore.record?.id ?? '')
      if (!userId) throw new Error('未登录')
      await dissolveSpace(space, userId)
      await afterSpaceRemoved(space.id)
    },
    [afterSpaceRemoved],
  )

  const refreshSpaces = useCallback(
    async (preferredSpaceId?: string | null) => {
      await refreshUserData(preferredSpaceId)
    },
    // refreshUserData closes over latest space state each render
    // refreshUserData 每次渲染都读到最新账本；依赖只留 currentSpaceId，避免回调身份抖动让子组件无意义刷新。
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentSpaceId],
  )

  // 找不到这条（已删除或刚换了账本）时当没有编辑对象，表单不会拿到一份 undefined 字段去渲染。
  const editing = editingId
    ? expenses.find((expense) => expense.id === editingId)
    : undefined

  const entryTripOverview = useMemo(
    () => buildTripOverview(expenses, currentTrip),
    [expenses, currentTrip],
  )

  // 正在编辑或记一笔时不算详情页，边距和底栏留白按表单走，而不是全宽详情。
  const showTripDetail =
    activeTab === 'list' && Boolean(selectedTrip) && !editing && !listComposer

  return (
    <CurrentSpaceProvider
      spaces={spaces}
      currentSpaceId={currentSpaceId}
      chooseSpace={chooseSpace}
      switchSpace={switchSpace}
      onSpaceJoined={handleSpaceJoined}
      onLeaveSpace={handleLeaveSpace}
      onDissolveSpace={handleDissolveSpace}
      refreshSpaces={refreshSpaces}
    >
    <div className="mx-auto flex h-[100dvh] max-w-lg flex-col overflow-hidden bg-[#f5f5f4] text-[#37352f]">
      {/* 4rem 约等于底栏高度，记一笔页用它留白；7rem 给其它页多留一截，避免最后一条被底栏挡住。键盘打开时底栏隐藏，改为很小的 pb。 */}
      <div
        className={`min-h-0 flex-1 overflow-x-hidden ${
          activeTab === 'entry' || activeTab === 'ledger'
            ? 'flex flex-col overflow-hidden'
            : 'overflow-y-auto overscroll-y-contain'
        } ${
          showTripDetail || activeTab === 'ledger' || activeTab === 'settings'
            ? 'px-0'
            : 'px-6'
        } ${
          activeTab === 'entry'
            ? isKeyboardOpen
              ? 'pb-2'
              : 'pb-[calc(4rem+max(env(safe-area-inset-bottom),var(--sab,0px)))]'
            : isKeyboardOpen
              ? 'pb-6'
              : 'pb-[calc(7rem+max(env(safe-area-inset-bottom),var(--sab,0px)))]'
        }`}
      >
        <div
          key={activeTab}
          className={`page-enter min-h-0 ${
            activeTab === 'entry' || activeTab === 'ledger'
              ? 'flex h-full min-h-0 flex-1 flex-col'
              : ''
          }`}
        >
          {activeTab === 'settings' ? <Settings onLogout={handleLogout} /> : null}
          {activeTab === 'ledger' ? <LedgerPage /> : null}
          {activeTab === 'settings' || activeTab === 'ledger' ? null : loadError ? (
            // 1.75rem：无安全区时的顶距兜底；5rem：把错误文案从状态栏下移到接近视觉中心
            <div
              className="space-y-4 pt-20 text-center"
              style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 5rem)' }}
            >
              <p className="text-sm font-light text-[#787774]">加载失败：{loadError}</p>
              <button
                type="button"
                className="text-sm font-light text-[#4a5568] underline-offset-2 active:opacity-70"
                onClick={() => {
                  setLoadError('')
                  setLoading(true)
                  setBootNonce((n) => n + 1)
                }}
              >
                点击重试
              </button>
            </div>
          ) : !spaceReady || (loading && !currentSpaceId) ? (
            // 与失败态相同的 1.75rem + 5rem，让「同步中」和「加载失败」停在同一高度。
            <div
              className="space-y-4 text-center"
              style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 5rem)' }}
            >
              <p className="text-sm font-light text-[#787774]">同步中…</p>
              <button
                type="button"
                className="text-sm font-light text-[#4a5568] underline-offset-2 active:opacity-70"
                onClick={() => {
                  setLoadError('')
                  setLoading(true)
                  setBootNonce((n) => n + 1)
                }}
              >
                点击重试
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'entry' ? (
                <div
                  className="flex min-h-0 flex-1 flex-col overflow-hidden"
                  // 1.75rem：记一笔页没有 sticky 顶栏时，自己补上状态栏兜底
                  style={{ paddingTop: 'var(--sat, 1.75rem)' }}
                >
                  <div className="shrink-0 space-y-2">
                    <EntryHeader
                      trips={tripChoices.map((trip) => trip.name)}
                      currentTrip={currentTrip}
                      syncing={expensesLoading}
                      onSelectTrip={(name) => chooseTrip(name)}
                      onCreateTrip={(name) => {
                        void handleCreateTrip(name)
                      }}
                    />
                    <VerifyBanner />
                  </div>
                  <ExpenseForm
                    key="entry-new"
                    fillHeight
                    trips={tripChoices}
                    currentTrip={currentTrip}
                    tripOverview={entryTripOverview}
                    onSubmit={(draft) => {
                      void addExpense(draft)
                    }}
                  />
                </div>
              ) : null}
              {activeTab === 'list' ? (
                <div
                  key={editingId ?? (listComposer ? 'compose' : selectedTrip ?? 'overview')}
                  className={
                    selectedTrip && !editing && !listComposer
                      ? 'trip-view flex min-h-full flex-col'
                      : 'trip-view space-y-6'
                  }
                >
                  {editing || listComposer ? (
                    <div
                      className="space-y-6"
                      // 1.75rem：足迹编辑/记一笔同样补状态栏，避免标题钻进刘海
                      style={{ paddingTop: 'var(--sat, 1.75rem)' }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          className="min-h-9 text-sm font-light text-[#787774]"
                          onClick={handleCancelListForm}
                        >
                          &lt; 返回
                        </button>
                        <h2 className="text-base font-light text-[#4a5568]">
                          {editing ? '编辑账单' : '记一笔'}
                        </h2>
                        <span className="w-10" aria-hidden="true" />
                      </div>
                      <div ref={formRef}>
                        <ExpenseForm
                          key={editingId ?? `compose-${selectedTrip ?? 'new'}`}
                          initial={editing}
                          trips={tripChoices}
                          currentTrip={selectedTrip ?? currentTrip}
                          onSubmit={
                            editingId
                              ? (draft) => {
                                  void updateExpenseRecord(editingId, draft)
                                }
                              : (draft) => {
                                  void handleListAddExpense(draft)
                                }
                          }
                        />
                      </div>
                    </div>
                  ) : selectedTrip ? (
                    <TripDetail
                      tripName={selectedTrip}
                      expenses={listedExpenses}
                      onBack={closeTrip}
                      onExport={() => {
                        void handleExportExcel(listedExpenses)
                      }}
                      onAdd={handleAddToTrip}
                      onEdit={handleEdit}
                      onDelete={(id) => {
                        void deleteExpenseRecord(id)
                      }}
                    />
                  ) : (
                    <>
                      <FootprintHeader
                        // 当前 id 在列表里找不到、或名字是空白时显示「未命名账本」，避免页头空白。
                        spaceLabel={
                          String(
                            spaces.find((item) => item.id === currentSpaceId)?.name ?? '',
                          ).trim() || '未命名账本'
                        }
                        memberCount={spaceMemberCount}
                        onExport={() => {
                          void handleExportExcel(expenses)
                        }}
                        onImportFile={handleImportFile}
                      />
                      <VerifyBanner />
                      <TripCovers
                        trips={tripChoices}
                        expenses={expenses}
                        onSelect={openTrip}
                        onGoEntry={() => handleTabChange('entry')}
                        onRenameTrip={handleRenameTrip}
                        onDeleteTrip={handleDeleteTrip}
                      />
                    </>
                  )}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
      <BottomNav
        activeTab={activeTab}
        onChange={handleTabChange}
        hidden={isKeyboardOpen}
      />
    </div>
    </CurrentSpaceProvider>
  )
}

/**
 * 根组件，也是登录门闸：authReady 之前只显示加载；已验证会话进 MainApp，否则进 Login。
 */
function App() {
  const [authReady, setAuthReady] = useState(false)
  const [authed, setAuthed] = useState(false)
  const [sessionExpiredOpen, setSessionExpiredOpen] = useState(false)

  /**
   * 业务请求发现会话失效时调用：清掉本地登录态，回到登录页，并弹出说明。
   */
  const handleSessionExpired = useCallback(() => {
    pb.authStore.clear()
    setAuthed(false)
    setSessionExpiredOpen(true)
  }, [])

  /** 只关闭「登录已失效」弹窗。真正的重新登录由 Login 完成。 */
  const dismissSessionExpired = useCallback(() => {
    setSessionExpiredOpen(false)
  }, [])

  // 依赖 []：根组件只水合一次会话，并监听 PocketBase 客户端被替换（用户改了服务器地址）。
  // unsub 先做成空函数，bind 之前如果 cleanup 也能安全调用。
  useEffect(() => {
    let cancelled = false
    let unsub = () => {}

    async function hydrateAuth() {
      // 开源构建必须先配置自己的 PocketBase。这里清掉本地会话，避免沿用演示或别人的服务器登录态。
      if (needsForcedServerConfig()) {
        pb.authStore.clear()
        if (!cancelled) {
          setAuthed(false)
          setAuthReady(true)
        }
        return
      }

      // 本地 JWT 看起来还没过期，服务端仍可能已作废，所以进主界面前要向 users 再刷新一次。
      const hadSession = pb.authStore.isValid && Boolean(pb.authStore.record?.id)
      if (pb.authStore.isValid) {
        try {
          await pb.collection('users').authRefresh()
        } catch {
          // 刷新失败说明本地 JWT 已不能用，清掉它。进页前确实有过会话才弹窗，避免从未登录也弹「已失效」。
          pb.authStore.clear()
          if (!cancelled && hadSession) {
            setSessionExpiredOpen(true)
          }
        }
      }
      // 未验证邮箱不算登录成功。清掉半成品会话，门闸才会停在登录页，而不是进主界面后处处 403。
      if (pb.authStore.isValid && !pb.authStore.record?.verified) {
        pb.authStore.clear()
      }
      if (!cancelled) {
        // verified 缺失按未登录。cancelled 时不再 setState，避免写到已卸载的根组件。
        setAuthed(pb.authStore.isValid && Boolean(pb.authStore.record?.verified))
        setAuthReady(true)
      }
    }

    function bindAuthStore() {
      unsub()
      unsub = pb.authStore.onChange(() => {
        const ok = pb.authStore.isValid && Boolean(pb.authStore.record?.verified)
        // 登录过程中若变成「有效但未验证」，立刻清掉，避免这里把 authed 设为 true 闪进主界面。
        if (pb.authStore.isValid && !pb.authStore.record?.verified) {
          pb.authStore.clear()
        }
        setAuthed(ok)
      })
    }

    bindAuthStore()
    void hydrateAuth()

    // 设置页换了 PocketBase 地址会派发该事件。旧的 onChange 绑在旧客户端上，必须重绑并再水合。
    function onClientChanged() {
      bindAuthStore()
      void hydrateAuth()
    }
    window.addEventListener('shilv-pb-client-changed', onClientChanged)

    return () => {
      // 卸载后丢掉在途的 authRefresh 结果，并解除会话监听和客户端切换监听。
      cancelled = true
      unsub()
      window.removeEventListener('shilv-pb-client-changed', onClientChanged)
    }
  }, [])

  return (
    <>
      <ToastHost />
      {!authReady ? (
        <div className="mx-auto flex h-[100dvh] max-w-lg items-center justify-center bg-[#f5f5f4] text-sm font-light text-[#9b9a97]">
          加载中…
        </div>
      ) : authed ? (
        <MainApp
          onSessionExpired={handleSessionExpired}
          onLogout={() => {
            pb.authStore.clear()
            setAuthed(false)
          }}
        />
      ) : (
        <Login
          onAuthed={() => {
            // 只有会话有效且邮箱已验证才进主界面。Login 回调时若仍未验证，保持停在登录页。
            if (pb.authStore.isValid && pb.authStore.record?.verified) {
              setAuthed(true)
            }
          }}
        />
      )}

      <CenterModal
        open={sessionExpiredOpen}
        title="登录已失效"
        onClose={dismissSessionExpired}
        showFooter={false}
      >
        <div className="space-y-5 px-5 pb-5 pt-2 text-center">
          <p className="text-sm font-light leading-relaxed text-[#9ca3af]">
            登录状态已过期，请重新登录后再继续
          </p>
          <button
            type="button"
            className="min-h-11 w-full rounded-xl border border-[#d4d4cf]/80 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
            onClick={dismissSessionExpired}
          >
            去登录
          </button>
        </div>
      </CenterModal>
    </>
  )
}

export default App
