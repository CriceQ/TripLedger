/**
 * @file 日常账本 · 当月每日金额横向对比柱图
 * @description
 * 左侧固定金额刻度；右侧可横滑柱区。
 * 仅显式选中日高亮并滚到中央；再点同一天由上层 toggle 清除。
 */
import { useEffect, useMemo, useRef } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import {
  buildDayCompareRowsInRange,
  formatDayAxisTick,
  formatDayCompareLabel,
  type DayCompareRow,
} from '@/components/business/summary/dailyDayCompareModel'
import type { MoneyMode } from '@/components/business/summary/dailyHeatmapModel'
import type { Expense } from '@/types'
import {
  formatAmountWithCurrency,
  type CurrencyDisplayMode,
} from '@/utils/currencyDisplay'
import type { DateRange } from '@/utils/dailyLedger'

/** 选中：主题深绿（呼应薄荷绿柱） */
const FILL_ACTIVE = '#10b981'
/** 有金额未选中：浅薄荷绿 */
const FILL_DAY = '#bbf7d0'
/** 零金额矮柱 */
const FILL_EMPTY = '#f1f5f9'

/** 左右图共用边距，保证刻度与柱高对齐 */
const CHART_MARGIN = { top: 22, right: 8, left: 0, bottom: 0 }

type Props = {
  expenses: Expense[]
  /** 全局时间范围：每日柱的唯一边界 */
  dateRange: DateRange
  currencyMode: CurrencyDisplayMode
  selectedDay: string
  onSelectDay: (isoDay: string) => void
  moneyMode?: MoneyMode
}

/** @description 按全局区间日金额柱图；点柱筛列表 */
export default function DailyDayCompare({
  expenses,
  dateRange,
  currencyMode,
  selectedDay,
  onSelectDay,
  moneyMode = 'expense',
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const moneyLabel = moneyMode === 'income' ? '收入' : '支出'
  const { rows, currency } = useMemo(
    () => buildDayCompareRowsInRange(expenses, dateRange, 3, moneyMode),
    [expenses, dateRange, moneyMode],
  )

  const yMax = useMemo(
    () => Math.max(...rows.map((row) => row.barValue), 1),
    [rows],
  )

  // 仅用户选中的日子高亮；未选中不高亮峰值（避免误筛列表）
  const activeKey = selectedDay
  const selected = rows.find((row) => row.key === activeKey)
  const activeIndex = useMemo(
    () => (activeKey ? rows.findIndex((row) => row.key === activeKey) : -1),
    [rows, activeKey],
  )

  // 选中日变化时，横滑容器平滑滚到该柱居中
  useEffect(() => {
    if (activeIndex < 0) return

    function scrollToActive() {
      const el = scrollRef.current
      if (!el) return
      const inner = el.firstElementChild as HTMLElement | null
      const contentWidth = inner?.offsetWidth ?? el.scrollWidth
      const dayCount = Math.max(rows.length, 1)
      const slotWidth = contentWidth / dayCount
      const targetCenter = activeIndex * slotWidth + slotWidth / 2
      const left = Math.max(
        0,
        Math.min(
          targetCenter - el.clientWidth / 2,
          contentWidth - el.clientWidth,
        ),
      )
      el.scrollTo({ left, behavior: 'smooth' })
    }

    const frame = window.requestAnimationFrame(scrollToActive)
    const timer = window.setTimeout(scrollToActive, 120)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [activeIndex, rows.length])

  function formatTopLabel(props: Record<string, unknown>) {
    const payload = props.payload as DayCompareRow | undefined
    if (!payload?.showLabel || payload.amount <= 0) return null
    const x = Number(props.x ?? 0)
    const y = Number(props.y ?? 0)
    const text = formatAmountWithCurrency(
      payload.amount,
      payload.currency || currency,
      currencyMode,
    )
    return (
      <text
        x={x}
        y={y - 6}
        textAnchor="middle"
        className="fill-[#94a3b8] text-[9px] font-light tabular-nums"
      >
        {text}
      </text>
    )
  }

  return (
    <div
      className="daily-month-chart space-y-2.5 outline-none focus:outline-none"
      data-summary-interactive
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
    >
      <div className="flex h-[168px] w-full select-none outline-none [-webkit-tap-highlight-color:transparent]">
        <div className="h-full w-9 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ ...CHART_MARGIN, right: 0 }}>
              <YAxis
                dataKey="barValue"
                domain={[0, yMax]}
                width={34}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                tickFormatter={formatDayAxisTick}
              />
              <XAxis dataKey="label" hide />
              <Bar dataKey="barValue" fill="transparent" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div
          ref={scrollRef}
          className="min-w-0 flex-1 overflow-x-auto [-webkit-overflow-scrolling:touch]"
        >
          <div className="h-full min-w-[500px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={CHART_MARGIN} barCategoryGap="18%">
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="3 3"
                  stroke="#f1f5f9"
                />
                <XAxis
                  dataKey="label"
                  axisLine={{ stroke: '#e5e7eb' }}
                  tickLine={false}
                  interval={0}
                  tick={{ fill: '#c4c0ba', fontSize: 9 }}
                />
                <YAxis hide domain={[0, yMax]} />
                <Bar
                  dataKey="barValue"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={14}
                  isAnimationActive={false}
                  activeBar={false}
                  onClick={(data) => {
                    const payload = (data as { payload?: DayCompareRow })
                      ?.payload
                    if (!payload?.key) return
                    onSelectDay(payload.key)
                  }}
                >
                  {rows.map((row) => {
                    const picked = Boolean(activeKey) && row.key === activeKey
                    const fill =
                      row.amount <= 0
                        ? FILL_EMPTY
                        : picked
                          ? FILL_ACTIVE
                          : FILL_DAY
                    return (
                      <Cell
                        key={row.key}
                        fill={fill}
                        fillOpacity={
                          row.amount <= 0 ? 1 : picked ? 1 : 0.85
                        }
                        stroke={row.amount <= 0 ? '#e2e8f0' : 'none'}
                        strokeWidth={row.amount <= 0 ? 1 : 0}
                        style={{ outline: 'none' }}
                      />
                    )
                  })}
                  <LabelList
                    dataKey="amount"
                    content={(props) =>
                      formatTopLabel(props as Record<string, unknown>)
                    }
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {selected ? (
        <p
          key={selected.key}
          className="soft-enter text-center text-[11px] font-light tabular-nums text-[#64748b]"
        >
          {formatDayCompareLabel(selected.key)} {moneyLabel}{' '}
          {formatAmountWithCurrency(
            selected.amount,
            selected.currency || currency,
            currencyMode,
          )}
        </p>
      ) : (
        <p className="text-center text-[11px] font-light text-[#c4c0ba]">
          点选日期查看当日{moneyLabel}
        </p>
      )}
    </div>
  )
}
