/**
 * @file 足迹页支出汇总卡
 * @description
 * 厚卡纸仪表盘：list / pie / line 循环切换。
 * 初始 viewMode 读设置页默认统计图；页内临时切换不写回默认值。
 * 饼图上环下例；折线图按分类金额起伏（非按日）；禁用图表指针交互。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { loadDefaultChartType, type SummaryChartType } from '@/storage'
import {
  Area,
  AreaChart,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import type { Category, Expense } from '@/types'
import { CATEGORIES, CURRENCIES } from '@/types'
import { categoryAccent, getCategoryColor } from '@/theme'
import SharePreviewModal from '@/components/business/SharePreviewModal'
import { showToast } from '@/components/ui/Toast'
import {
  captureSummaryCardElement,
  lightHaptic,
  shareSummaryImageDataUrl,
} from '@/lib/shareSummaryCard'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import {
  currencyLabel,
  formatAmountWithCurrency,
} from '@/utils/currencyDisplay'
import { formatBaseApprox, sumToBase } from '@/utils/fx'

const LINE_STROKE = '#64b5f6'
const AREA_GRADIENT_ID = 'summaryCategoryArea'

/**
 * @description 把马卡龙色略加深，作折线金额标签，仍与分类圆点同色系
 */
function deepenMacaron(hex: string): string {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim())
  if (!match) return '#4a5568'
  const deepen = (channel: string) =>
    Math.max(0, Math.round(Number.parseInt(channel, 16) * 0.72))
      .toString(16)
      .padStart(2, '0')
  return `#${deepen(match[1])}${deepen(match[2])}${deepen(match[3])}`
}

/**
 * @description 折线节点：按分类填马卡龙色，白描边
 */
function CustomDot(props: {
  cx?: number
  cy?: number
  payload?: { category?: string }
}) {
  const { cx, cy, payload } = props
  if (cx == null || cy == null) return null
  const fill = getCategoryColor(String(payload?.category ?? ''))
  return (
    <circle cx={cx} cy={cy} r={4} fill={fill} stroke="#fff" strokeWidth={2} />
  )
}

/**
 * @description 折线金额标签：与分类圆点同色系；金额走全局 formatAmountWithCurrency
 * props 放宽为 any：对齐 recharts LabelList content 的宽松 Props，避免 value: null 类型冲突。
 */
function makeCustomAmountLabel(
  currencyCode: string,
  mode: ReturnType<typeof useCurrencyDisplayMode>,
) {
  return function CustomAmountLabel(props: {
    x?: string | number
    y?: string | number
    value?: unknown
    payload?: { category?: string }
  }) {
    const { x, y, value, payload } = props
    if (x == null || y == null) return null
    const n = Number(value)
    if (!Number.isFinite(n)) return null
    const text = formatAmountWithCurrency(n, currencyCode, mode)
    const fill = deepenMacaron(getCategoryColor(String(payload?.category ?? '')))
    return (
      <text
        x={Number(x)}
        y={Number(y) - 8}
        fill={fill}
        fontSize={10}
        textAnchor="middle"
      >
        {text}
      </text>
    )
  }
}

type ViewMode = SummaryChartType

type CurrencySummary = {
  currency: string
  total: number
  count: number
  byCategory: { category: Category; total: number }[]
}

const VIEW_ORDER: ViewMode[] = ['list', 'pie', 'line']

const DASHBOARD_CARD =
  'rounded-2xl border border-[#e5e7eb] bg-[#fdfdfc] shadow-[0_2px_10px_rgba(0,0,0,0.04)]'

/**
 * @description 将账单聚合成「币种 → 分类」
 */
function summarize(expenses: Expense[]): CurrencySummary[] {
  const totals = new Map<string, Map<Category, number>>()
  const counts = new Map<string, number>()

  for (const expense of expenses) {
    const byCategory = totals.get(expense.currency) ?? new Map<Category, number>()
    byCategory.set(
      expense.category,
      (byCategory.get(expense.category) ?? 0) + expense.amount,
    )
    totals.set(expense.currency, byCategory)
    counts.set(expense.currency, (counts.get(expense.currency) ?? 0) + 1)
  }

  const ordered = [
    ...CURRENCIES.filter((currency) => totals.has(currency)),
    ...[...totals.keys()].filter(
      (currency) => !(CURRENCIES as readonly string[]).includes(currency),
    ),
  ]

  return ordered.map((currency) => {
    const byCategory = totals.get(currency) ?? new Map<Category, number>()
    const rows = CATEGORIES.flatMap((category) => {
      const total = byCategory.get(category) ?? 0
      return total === 0 ? [] : [{ category, total }]
    })
    const total = rows.reduce((sum, row) => sum + row.total, 0)
    return {
      currency,
      total,
      count: counts.get(currency) ?? 0,
      byCategory: rows,
    }
  })
}

function ViewModeIcon({ mode }: { mode: ViewMode }) {
  const common = 'h-4 w-4'
  if (mode === 'pie') {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3a9 9 0 1 0 9 9h-9V3z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M13.5 3.2A9 9 0 0 1 20.8 10.5H13.5V3.2z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  if (mode === 'line') {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4 16.5 9 10l4 3.5 7-9"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  return (
    <svg className={common} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 7h14M5 12h14M5 17h10"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

type SummaryProps = {
  tripName: string
  expenses: Expense[]
  /** 正数预算（基准币）；无预算不展示进度条 */
  budget?: number | null
  selectedCategory: string
  onSelectCategory: (category: string) => void
}

/** 预算进度：≤80% 主题灰蓝，≤100% 橙，超支红 */
function budgetBarTone(ratio: number): {
  bar: string
  text: string
  over: boolean
} {
  if (ratio > 1) {
    return { bar: '#ef4444', text: '#dc2626', over: true }
  }
  if (ratio > 0.8) {
    return { bar: '#f59e0b', text: '#b45309', over: false }
  }
  return { bar: '#4a5568', text: '#64748b', over: false }
}

const LONG_PRESS_MS = 600
const MOVE_CANCEL_PX = 12

export default function Summary({
  tripName: _tripName,
  expenses,
  budget = null,
  selectedCategory,
  onSelectCategory,
}: SummaryProps) {
  // 仅作初始值；页内 cycle 不写 localStorage，退出再进仍用设置默认
  const [viewMode, setViewMode] = useState<ViewMode>(() => loadDefaultChartType())
  const currencyMode = useCurrencyDisplayMode()
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()
  const [pressing, setPressing] = useState(false)
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [sharingOut, setSharingOut] = useState(false)
  const summaryRef = useRef<HTMLElement>(null)
  const longPressTimer = useRef<number | null>(null)
  const pressOrigin = useRef<{ x: number; y: number } | null>(null)
  const capturingRef = useRef(false)

  const visible = selectedCategory
    ? expenses.filter((expense) => expense.category === selectedCategory)
    : expenses

  const summaries = useMemo(() => summarize(visible), [visible])
  const primary = summaries[0]
  const totalCount = visible.length
  const amount = primary?.total ?? 0
  const primaryCurrency = primary?.currency ?? 'CNY'
  const amountText = formatAmountWithCurrency(amount, primaryCurrency, currencyMode)
  const categories = primary?.byCategory ?? []
  const isAll = !selectedCategory
  const chartAmountLabel = useMemo(
    () => makeCustomAmountLabel(primaryCurrency, currencyMode),
    [primaryCurrency, currencyMode],
  )

  /** 预算进度：整趟行程按汇率折算到基准币后再比预算 */
  const budgetMeta = useMemo(() => {
    if (!isAll || budget == null || !(budget > 0)) return null
    const spentBase = sumToBase(expenses, baseCurrency, rates)
    if (spentBase == null) {
      return {
        ratio: 0,
        tone: budgetBarTone(0),
        remaining: budget,
        pct: 0,
        fillPct: 0,
        pendingRates: true as const,
      }
    }
    const ratio = spentBase / budget
    const tone = budgetBarTone(ratio)
    const remaining = budget - spentBase
    const pct = Math.min(999, Math.round(ratio * 100))
    const fillPct = Math.min(100, Math.max(0, ratio * 100))
    return { ratio, tone, remaining, pct, fillPct, pendingRates: false as const }
  }, [budget, isAll, expenses, baseCurrency, rates])

  /** 有外币且汇率齐全时，底部显示折算合计 */
  const baseTotalHint = useMemo(() => {
    const hasForeign = visible.some(
      (row) => row.currency.trim().toUpperCase() !== baseCurrency.trim().toUpperCase(),
    )
    if (!hasForeign) return null
    const total = sumToBase(visible, baseCurrency, rates)
    if (total == null) return null
    return formatBaseApprox(total, baseCurrency, currencyMode)
  }, [visible, baseCurrency, rates, currencyMode])

  // 切到具体分类时图表无意义，强制回到文字列表，并隐藏切换钮
  useEffect(() => {
    if (selectedCategory) setViewMode('list')
  }, [selectedCategory])

  useEffect(() => {
    return () => {
      if (longPressTimer.current != null) window.clearTimeout(longPressTimer.current)
    }
  }, [])

  /** 饼图 / 折线图共用：按分类聚合的主币种数据 */
  const categoryChartData = useMemo(
    () =>
      categories.map((row) => ({
        name: row.category,
        category: row.category,
        amount: row.total,
        value: row.total,
        fill: getCategoryColor(row.category),
      })),
    [categories],
  )

  if (!selectedCategory && expenses.length === 0) {
    return <p className="text-sm font-light text-[#9ca3af]">当前筛选没有记录</p>
  }

  function cycleViewMode() {
    const index = VIEW_ORDER.indexOf(viewMode)
    setViewMode(VIEW_ORDER[(index + 1) % VIEW_ORDER.length])
  }

  function clearLongPress() {
    if (longPressTimer.current != null) {
      window.clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
    pressOrigin.current = null
    setPressing(false)
  }

  function closePreview() {
    setPreviewOpen(false)
    setPreviewImage(null)
    setSharingOut(false)
  }

  async function triggerCapturePreview() {
    clearLongPress()
    const node = summaryRef.current
    if (!node || capturingRef.current || previewOpen) return
    capturingRef.current = true
    showToast('正在生成海报...')
    try {
      const dataUrl = await captureSummaryCardElement(node)
      setPreviewImage(dataUrl)
      setPreviewOpen(true)
      lightHaptic()
    } catch (error) {
      const message = error instanceof Error ? error.message : '生成失败'
      showToast(message.startsWith('生成') ? message : `生成失败：${message}`)
    } finally {
      capturingRef.current = false
    }
  }

  async function confirmShare() {
    if (!previewImage || sharingOut) return
    setSharingOut(true)
    try {
      await shareSummaryImageDataUrl(previewImage)
      closePreview()
    } catch (error) {
      const message = error instanceof Error ? error.message : '分享失败'
      if (!/abort|cancel|取消/i.test(message)) {
        showToast(message.startsWith('分享') ? message : `分享失败：${message}`)
      }
      closePreview()
    }
  }

  function beginLongPress(clientX: number, clientY: number, target: EventTarget | null) {
    if ((target as HTMLElement | null)?.closest?.('button')) return
    clearLongPress()
    pressOrigin.current = { x: clientX, y: clientY }
    setPressing(true)
    longPressTimer.current = window.setTimeout(() => {
      longPressTimer.current = null
      void triggerCapturePreview()
    }, LONG_PRESS_MS)
  }

  function moveLongPress(clientX: number, clientY: number) {
    const origin = pressOrigin.current
    if (!origin) return
    if (
      Math.hypot(clientX - origin.x, clientY - origin.y) > MOVE_CANCEL_PX
    ) {
      clearLongPress()
    }
  }

  const showHero = viewMode === 'list'

  return (
    <>
    <section
      ref={summaryRef}
      className={`touch-callout-none ${DASHBOARD_CARD} px-5 py-4 transition-[min-height,transform] duration-200 ${
        pressing ? 'scale-[0.98]' : 'scale-100'
      }`}
      onContextMenu={(event) => event.preventDefault()}
      onTouchStart={(event) => {
        const touch = event.touches[0]
        if (!touch) return
        beginLongPress(touch.clientX, touch.clientY, event.target)
      }}
      onTouchMove={(event) => {
        const touch = event.touches[0]
        if (!touch) return
        moveLongPress(touch.clientX, touch.clientY)
      }}
      onTouchEnd={clearLongPress}
      onTouchCancel={clearLongPress}
      onMouseDown={(event) => {
        if (event.button !== 0) return
        beginLongPress(event.clientX, event.clientY, event.target)
      }}
      onMouseMove={(event) => {
        if (event.buttons !== 1) return
        moveLongPress(event.clientX, event.clientY)
      }}
      onMouseUp={clearLongPress}
      onMouseLeave={clearLongPress}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-light tracking-wide text-[#c4c0ba]">
          {selectedCategory ? selectedCategory : '总支出'}
        </p>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#f3f4f6] px-2 py-0.5 text-[10px] font-light text-[#9ca3af]">
            共 {totalCount} 笔
          </span>
          {isAll ? (
            <button
              type="button"
              aria-label={`切换视图，当前 ${viewMode}`}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#7a8a9e] transition-opacity active:opacity-50"
              onClick={cycleViewMode}
            >
              <ViewModeIcon mode={viewMode} />
            </button>
          ) : null}
        </div>
      </div>

      {/* key 强制重挂载 + soft-enter：文字/环/折线切换统一轻浮上场 */}
      <div key={viewMode} className="soft-enter">
        {/* 金额：list 大号；pie/line 小号，避免抢图表视线 */}
        {showHero ? (
          <div className="mt-2">
            <p className="text-4xl font-medium tracking-tight tabular-nums text-[#1e293b]">
              {amountText}
            </p>
          </div>
        ) : viewMode === 'pie' || viewMode === 'line' ? (
          <div className="mt-2">
            <p className="text-xl font-medium leading-none tabular-nums tracking-tight text-[#1e293b]">
              {amountText}
            </p>
          </div>
        ) : null}

        {/* 预算条：挂在金额下、图表上，三种视图常驻 */}
        {budgetMeta ? (
          <div className={`space-y-1 ${showHero ? 'mt-2.5' : 'mt-2'}`}>
            <div
              className={`w-full overflow-hidden rounded-full bg-[#eceae6] ${
                showHero ? 'h-[3px]' : 'h-0.5'
              }`}
            >
              <div
                className="h-full rounded-full transition-[width] duration-300 ease-out"
                style={{
                  width: `${budgetMeta.fillPct}%`,
                  backgroundColor: budgetMeta.tone.bar,
                }}
              />
            </div>
            <p
              className={`font-light tabular-nums ${
                showHero ? 'text-[11px]' : 'text-[10px]'
              }`}
              style={{ color: budgetMeta.tone.text }}
            >
              {budgetMeta.pendingRates
                ? '暂无汇率，可到设置里刷新后查看预算进度'
                : budgetMeta.tone.over
                  ? `已超支 ${formatAmountWithCurrency(
                      Math.abs(budgetMeta.remaining),
                      baseCurrency,
                      currencyMode,
                    )}`
                  : `已用预算 ${budgetMeta.pct}% · 剩余 ${formatAmountWithCurrency(
                      budgetMeta.remaining,
                      baseCurrency,
                      currencyMode,
                    )}`}
            </p>
          </div>
        ) : null}

        {showHero ? (
          <>
            {summaries.length > 1 ? (
              <div className="mt-1.5 space-y-0.5">
                {summaries.slice(1).map((summary) => (
                  <p
                    key={summary.currency}
                    className="text-[10px] font-light tabular-nums text-[#b0b8c4]"
                  >
                    {formatAmountWithCurrency(
                      summary.total,
                      summary.currency,
                      currencyMode,
                    )}{' '}
                    · {summary.count} 笔
                  </p>
                ))}
              </div>
            ) : null}

            {isAll && categories.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                {categories.map((row) => (
                  <span
                    key={row.category}
                    className="inline-flex max-w-[calc(50%-0.5rem)] min-w-0 items-center gap-1.5"
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: getCategoryColor(row.category) }}
                    />
                    <span className="truncate text-[11px] font-light text-[#9b9a97]">
                      {row.category}
                    </span>
                    <span className="shrink-0 text-[11px] font-medium tabular-nums text-[#64748b]">
                      {formatAmountWithCurrency(
                        row.total,
                        primaryCurrency,
                        currencyMode,
                      )}
                    </span>
                  </span>
                ))}
              </div>
            ) : null}

            {!isAll ? (
              <p className="mt-2 text-[11px] font-light text-[#c4c0ba]">
                该分类共计 {totalCount} 笔账单
              </p>
            ) : null}
          </>
        ) : null}

        {viewMode === 'pie' ? (
          <div className="mt-3 flex w-full flex-col items-center justify-center">
            {categoryChartData.length === 0 ? (
              <p className="flex h-[140px] items-center justify-center text-sm font-light text-[#c4c0ba]">
                暂无分类数据
              </p>
            ) : (
              <div className="flex w-full flex-col items-center gap-5">
                {/* 苹果风圆环：间隙 + 圆角端头 */}
                <div className="pointer-events-none relative h-[160px] w-full max-w-[180px] select-none [-webkit-tap-highlight-color:transparent] [&_svg]:outline-none">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                      <Pie
                        data={categoryChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={70}
                        paddingAngle={6}
                        cornerRadius={8}
                        stroke="none"
                        activeShape={false}
                        isAnimationActive={false}
                      >
                        {categoryChartData.map((entry) => (
                          <Cell
                            key={entry.category}
                            fill={entry.fill}
                            stroke="none"
                            style={{ outline: 'none' }}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 px-1">
                  {categoryChartData.map((row) => (
                    <button
                      key={row.category}
                      type="button"
                      className="inline-flex items-center gap-1.5 text-xs text-[#4a5568] transition-opacity active:opacity-70"
                      onClick={() => {
                        if (isAll) onSelectCategory(row.category)
                      }}
                    >
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: row.fill }}
                      />
                      <span className="font-light">{row.category}</span>
                      <span className="font-medium tabular-nums">
                        {formatAmountWithCurrency(
                          row.value,
                          primaryCurrency,
                          currencyMode,
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}

        {viewMode === 'line' ? (
          <div className="pointer-events-none mt-2 h-[180px] w-full select-none [-webkit-tap-highlight-color:transparent] [&_svg]:outline-none">
            {categoryChartData.length === 0 ? (
              <p className="flex h-full items-center justify-center text-sm font-light text-[#c4c0ba]">
                暂无分类数据
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={categoryChartData}
                  margin={{ top: 20, right: 12, left: 12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id={AREA_GRADIENT_ID} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={LINE_STROKE} stopOpacity={0.3} />
                      <stop offset="100%" stopColor={LINE_STROKE} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="category"
                    tick={{ fill: '#9ca3af', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    dy={2}
                  />
                  <YAxis hide />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    name="分类支出"
                    stroke={LINE_STROKE}
                    strokeWidth={2.5}
                    fill={`url(#${AREA_GRADIENT_ID})`}
                    dot={<CustomDot />}
                    activeDot={false}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="amount"
                      content={chartAmountLabel as never}
                    />
                  </Area>
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        ) : null}

        {baseTotalHint ? (
          <p className="mt-3 text-[10px] font-light tabular-nums text-gray-400">
            折合{currencyLabel(baseCurrency, currencyMode)}共计 {baseTotalHint}
          </p>
        ) : null}
      </div>
    </section>

    <SharePreviewModal
      open={previewOpen}
      previewImage={previewImage}
      sharing={sharingOut}
      onClose={closePreview}
      onShare={() => {
        void confirmShare()
      }}
    />
    </>
  )
}

export function categoryDotColor(category: string): string {
  return categoryAccent(category)
}
