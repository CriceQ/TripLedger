/**
 * @file 日常账本 · 当月每日金额横向对比柱图
 * @description
 * 聚合数据、选中滚动与脚注；柱体绘制交给 DailyDayBars。
 * 再点同一天由上层 toggle 清除筛选。
 */
import { useEffect, useMemo, useRef } from 'react'
import DailyDayBars from '@/components/business/summary/DailyDayBars'
import {
  buildDayCompareRowsInRange,
  formatDayCompareLabel,
} from '@/components/business/summary/dailyDayCompareModel'
import type {
  DailyHeatmapData,
  MoneyMode,
} from '@/components/business/summary/dailyHeatmapModel'
import type { Expense } from '@/types'
import {
  formatAmountWithCurrency,
  type CurrencyDisplayMode,
} from '@/utils/currencyDisplay'
import type { DateRange } from '@/utils/dailyLedger'

type Props = {
  expenses: Expense[]
  /** 全局时间范围：每日柱的唯一边界 */
  dateRange: DateRange
  currencyMode: CurrencyDisplayMode
  selectedDay: string
  onSelectDay: (isoDay: string) => void
  moneyMode?: MoneyMode
  /** 服务端按日聚合（优先于本地 expenses） */
  heatData?: DailyHeatmapData | null
  /** 顶部大盘同口径合计；用于校正柱图求和 */
  expectedTotal?: number | null
  /** 「按日」组合：矮柱 + 脚注保留选中金额 */
  compact?: boolean
}

/** @description 按全局区间日金额柱图；点柱筛列表，无系统高亮框 */
export default function DailyDayCompare({
  expenses,
  dateRange,
  currencyMode,
  selectedDay,
  onSelectDay,
  moneyMode = 'expense',
  heatData = null,
  expectedTotal = null,
  compact = false,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const moneyLabel = moneyMode === 'income' ? '收入' : '支出'
  const { rows, currency } = useMemo(
    () =>
      buildDayCompareRowsInRange(
        expenses,
        dateRange,
        3,
        moneyMode,
        heatData,
        expectedTotal,
      ),
    [expenses, dateRange, moneyMode, heatData, expectedTotal],
  )

  const yMax = useMemo(
    () => Math.max(...rows.map((row) => row.barValue), 1),
    [rows],
  )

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

  function handleSelectIndex(index: number) {
    const row = rows[index]
    if (!row?.key) return
    onSelectDay(row.key)
  }

  return (
    <div
      className={`daily-month-chart outline-none focus:outline-none ${
        compact ? 'space-y-1.5' : 'space-y-2.5'
      }`}
      data-summary-interactive
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
    >
      <DailyDayBars
        rows={rows}
        yMax={yMax}
        currency={currency}
        currencyMode={currencyMode}
        activeKey={activeKey}
        moneyLabel={moneyLabel}
        scrollRef={scrollRef}
        onSelectIndex={handleSelectIndex}
        compact={compact}
      />

      {selected ? (
        <p
          key={selected.key}
          className={`soft-enter text-center font-light tabular-nums text-ink-soft ${
            compact ? 'text-[10px]' : 'text-[11px]'
          }`}
        >
          {formatDayCompareLabel(selected.key)} · {moneyLabel}{' '}
          {formatAmountWithCurrency(
            selected.amount,
            selected.currency || currency,
            currencyMode,
          )}
        </p>
      ) : (
        <p
          className={`text-center font-light text-mute-warm-soft ${
            compact ? 'text-[10px]' : 'text-[11px]'
          }`}
        >
          点选日期查看当日{moneyLabel}
        </p>
      )}
    </div>
  )
}
