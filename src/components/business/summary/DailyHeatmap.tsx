// size-exempt: 热力日历导航与选中环交互一体，强相关不宜再拆
/**
 * @file 日常账本 · 单月日历热力图
 * @description 小巧半透明方块；视图月份钳在全局 dateRange 内。
 */
import { useEffect, useMemo, useState } from 'react'
import {
  WEEKDAY_LABELS,
  buildDailyMoneyHeatmap,
  buildMonthCells,
  formatHeatDayLabel,
  formatHeatDayParts,
  heatAmountTextClass,
  heatCellClass,
  localTodayIso,
  toIsoDay,
  type DailyHeatmapData,
  type MoneyMode,
} from '@/components/business/summary/dailyHeatmapModel'
import EmptyState from '@/components/ui/EmptyState'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import type { Expense } from '@/types'
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'
import {
  isDateInRange,
  listMonthKeysInRange,
  parseIsoDay,
  type DateRange,
} from '@/utils/dailyLedger'

type Props = {
  expenses: Expense[]
  /** 全局时间范围：日历导航与选日的唯一边界 */
  dateRange: DateRange
  /** 列表按日筛选 ISO；空 = 未筛 */
  selectedDay: string
  onSelectDay: (isoDay: string) => void
  /** 嵌在汇总卡内时去掉外层厚卡片 */
  embedded?: boolean
  /** 支出 / 收入口径 */
  moneyMode?: MoneyMode
  /** 服务端按日聚合（优先于本地 expenses 聚合） */
  heatData?: DailyHeatmapData | null
  /** 「按日」组合：缩小格子与间距 */
  compact?: boolean
  /** 「按日」组合：摘要交给柱图脚注，热力不再重复 */
  hideCaption?: boolean
}

/** @description 日系极简单月日历热力图 */
export default function DailyHeatmap({
  expenses,
  dateRange,
  selectedDay,
  onSelectDay,
  embedded = false,
  moneyMode = 'expense',
  heatData = null,
  compact = false,
  hideCaption = false,
}: Props) {
  const currencyMode = useCurrencyDisplayMode()
  const moneyLabel = moneyMode === 'income' ? '收入' : '支出'
  const data = useMemo(
    () => heatData ?? buildDailyMoneyHeatmap(expenses, moneyMode),
    [heatData, expenses, moneyMode],
  )
  // 整段区间没有任何金额时，用日历空态替代干瘪网格
  const hasAnyMoney = useMemo(
    () => Object.values(data.byDay).some((value) => value > 0),
    [data.byDay],
  )

  const allowedMonths = useMemo(
    () => listMonthKeysInRange(dateRange),
    [dateRange],
  )
  const rangeStart = parseIsoDay(dateRange.start)
  const initialYear = rangeStart?.year ?? data.initialYear
  const initialMonth = rangeStart?.month ?? data.initialMonth

  const [viewYear, setViewYear] = useState(initialYear)
  const [viewMonth, setViewMonth] = useState(initialMonth)

  // 全局区间变化时回到区间起始月
  useEffect(() => {
    setViewYear(initialYear)
    setViewMonth(initialMonth)
  }, [initialYear, initialMonth])

  const cells = useMemo(
    () => buildMonthCells(viewYear, viewMonth),
    [viewYear, viewMonth],
  )

  const viewKey = `${viewYear}-${String(viewMonth).padStart(2, '0')}`
  const canPrev =
    allowedMonths.length > 0 && allowedMonths[0] !== viewKey
  const canNext =
    allowedMonths.length > 0 &&
    allowedMonths[allowedMonths.length - 1] !== viewKey

  const today = localTodayIso()
  const todayInView =
    today.startsWith(`${viewKey}-`) && isDateInRange(today, dateRange)
  const defaultFocus = todayInView
    ? today
    : dateRange.start.startsWith(viewKey)
      ? dateRange.start
      : toIsoDay(viewYear, viewMonth, 1)
  const displayDay = selectedDay || defaultFocus
  const dayTotal = data.byDay[displayDay] ?? 0
  const amountText = formatAmountWithCurrency(
    dayTotal,
    data.currency,
    currencyMode,
  )
  const dayParts = formatHeatDayParts(displayDay)

  function shiftMonth(delta: number) {
    const cursor = new Date(viewYear, viewMonth - 1 + delta, 1)
    const nextKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
    if (!allowedMonths.includes(nextKey)) return
    setViewYear(cursor.getFullYear())
    setViewMonth(cursor.getMonth() + 1)
  }

  const shell = embedded
    ? compact
      ? 'px-0 py-0'
      : 'px-0 py-1'
    : 'rounded-2xl border border-hairline/40 bg-paper px-2 py-3 shadow-paper-sm'
  // compact：格子与间距压矮，给柱图让出高度预算
  const cellBox = compact ? 'h-5 w-5' : 'h-7 w-7'
  const navBtn = compact
    ? 'flex h-6 w-6 items-center justify-center rounded-full text-mute transition-opacity active:opacity-60 disabled:opacity-25'
    : 'flex h-7 w-7 items-center justify-center rounded-full text-mute transition-opacity active:opacity-60 disabled:opacity-25'
  const gridGap = compact
    ? 'grid w-full grid-cols-7 justify-items-center gap-y-1 overflow-visible py-0.5'
    : 'grid w-full grid-cols-7 justify-items-center gap-y-2.5 overflow-visible py-1'
  const ringCls = compact
    ? 'z-10 font-bold text-ink-deep ring-2 ring-[#10b981] ring-offset-1 ring-offset-white'
    : 'z-10 font-bold text-ink-deep ring-2 ring-[#10b981] ring-offset-2 ring-offset-white'

  return (
    <section
      className={shell}
      data-summary-interactive
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
    >
      {/* 月份切换；摘要可隐藏（按日组合交给柱图脚注） */}
      <div
        className={`flex flex-col ${compact ? 'mb-1.5 gap-1' : 'mb-2.5 gap-1.5'}`}
      >
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="上个月"
            disabled={!canPrev}
            className={navBtn}
            onClick={() => shiftMonth(-1)}
          >
            ‹
          </button>
          <p
            className={`font-light tracking-wide text-ink-soft ${
              compact ? 'text-[11px]' : 'text-[12px]'
            }`}
          >
            {viewYear}年{viewMonth}月
          </p>
          <button
            type="button"
            aria-label="下个月"
            disabled={!canNext}
            className={navBtn}
            onClick={() => shiftMonth(1)}
          >
            ›
          </button>
        </div>

        {!hideCaption ? (
          <p
            key={displayDay}
            className="soft-enter flex items-baseline justify-center gap-1.5 text-center tabular-nums"
          >
            {dayParts ? (
              <>
                <span className="text-sm font-medium text-ink-deep">
                  {dayParts.monthText}
                  <span className="text-base tracking-tight">
                    {dayParts.dayText}
                  </span>
                </span>
                <span className="text-sm font-medium text-mute">·</span>
                <span
                  className={`text-sm font-medium ${heatAmountTextClass(dayTotal)}`}
                >
                  {moneyLabel} {amountText}
                </span>
              </>
            ) : (
              <span className="text-sm font-medium text-ink-deep">
                {formatHeatDayLabel(displayDay)} · {moneyLabel} {amountText}
              </span>
            )}
          </p>
        ) : null}
      </div>

      {!hasAnyMoney ? (
        <EmptyState
          compact
          illustration="calendar"
          title={`这段时间还没有${moneyLabel}`}
          hint="记几笔之后，日历会慢慢亮起来"
        />
      ) : (
        /* 通栏 7 列均分：方块居中落在各自列内，右侧不留空带 */
        <div className="w-full">
          <div
            className={`grid w-full grid-cols-7 justify-items-center ${
              compact ? 'mb-1 gap-y-1' : 'mb-1.5 gap-y-1.5'
            }`}
          >
            {WEEKDAY_LABELS.map((label) => (
              <p
                key={label}
                className={`flex items-center justify-center font-light text-mute ${
                  compact
                    ? 'h-3.5 w-5 text-[8px]'
                    : 'h-4 w-7 text-[9px]'
                }`}
              >
                {label}
              </p>
            ))}
          </div>

          {/* gap 略加大，给选中 ring-offset 留出空间，避免被相邻格裁切 */}
          <div className={gridGap}>
            {cells.map((day, index) => {
              if (day == null) {
                return <div key={`pad-${index}`} className={cellBox} />
              }
              const iso = toIsoDay(viewYear, viewMonth, day)
              const inRange = isDateInRange(iso, dateRange)
              const amount = inRange ? (data.byDay[iso] ?? 0) : 0
              const selected = selectedDay === iso
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={!inRange}
                  aria-label={`${formatHeatDayLabel(iso)} ${moneyLabel} ${amount}`}
                  className={`flex items-center justify-center rounded-md tabular-nums transition-[box-shadow,color,font-weight] duration-150 active:opacity-80 disabled:opacity-30 ${cellBox} ${
                    compact ? 'text-[8px]' : 'text-[9px]'
                  } ${heatCellClass(amount)} ${
                    selected ? ringCls : 'font-medium'
                  }`}
                  onClick={() => {
                    if (!inRange) return
                    onSelectDay(iso)
                  }}
                >
                  {day}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
