/**
 * @file 日常行程小结一行文案
 * @description
 * 未选日：本月 Top1（可带上月环比）；
 * 日历选中某日：切换为「本日」Top1。挂在汇总卡底部，极小字号不抢戏。
 */
import { useMemo } from 'react'
import type { Expense } from '@/types'
import { deepenMacaron } from '@/components/business/summary/summaryModel'
import {
  buildDailyDayInsight,
  buildDailyMonthInsight,
  previousDailyTripName,
  shouldShowDailyMonthInsight,
} from '@/components/business/summary/dailyMonthInsight'
import { getCategoryColor } from '@/config/theme'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'

type DailyMonthTipProps = {
  tripName: string
  /** 当前日常行程账单 */
  expenses: Expense[]
  /** 账本全部账单，用于找上月同名日常行程 */
  ledgerExpenses: Expense[]
  /** 日历选中日 ISO；空 = 本月小结 */
  selectedDay?: string
}

function SparklesIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="mt-0.5 h-3 w-3 shrink-0 text-[#94a3b8]"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
      <path d="m5.6 5.6 2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
      <circle cx="12" cy="12" r="2.2" />
    </svg>
  )
}

/** @description 日常行程专用；非日常或无 tripName 时返回 null */
export default function DailyMonthTip({
  tripName,
  expenses,
  ledgerExpenses,
  selectedDay = '',
}: DailyMonthTipProps) {
  const currencyMode = useCurrencyDisplayMode()
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()

  const dayInsight = useMemo(() => {
    if (!selectedDay) return null
    if (!shouldShowDailyMonthInsight(tripName)) return null
    const dayRows = expenses.filter(
      (row) => row.date.slice(0, 10) === selectedDay,
    )
    return buildDailyDayInsight(dayRows)
  }, [selectedDay, tripName, expenses])

  const monthInsight = useMemo(() => {
    if (selectedDay) return null
    if (!shouldShowDailyMonthInsight(tripName)) return null
    const prevName = previousDailyTripName(tripName)
    const previousExpenses = prevName
      ? ledgerExpenses.filter((row) => row.tripName.trim() === prevName)
      : []
    return buildDailyMonthInsight(
      expenses,
      previousExpenses,
      baseCurrency,
      rates,
    )
  }, [
    selectedDay,
    tripName,
    expenses,
    ledgerExpenses,
    baseCurrency,
    rates,
  ])

  const rowClass =
    'flex items-start gap-1.5 text-[11px] font-light leading-relaxed text-[#64748b]'

  // —— 本日小结 ——
  if (selectedDay && dayInsight) {
    if (dayInsight.kind === 'empty') {
      return (
        <p key={`day-empty-${selectedDay}`} className={`soft-enter ${rowClass}`}>
          <SparklesIcon />
          <span>本日还没有支出记录。</span>
        </p>
      )
    }
    const categoryColor = deepenMacaron(
      getCategoryColor(dayInsight.topCategory),
    )
    const totalText = formatAmountWithCurrency(
      dayInsight.total,
      dayInsight.currency,
      currencyMode,
    )
    return (
      <p key={`day-${selectedDay}`} className={`soft-enter ${rowClass}`}>
        <SparklesIcon />
        <span>
          本日
          <span style={{ color: categoryColor }}>
            【{dayInsight.topCategory}】
          </span>
          花得最多，共计 {totalText}。
        </span>
      </p>
    )
  }

  if (!monthInsight) return null

  if (monthInsight.kind === 'empty') {
    return (
      <p className={rowClass}>
        <SparklesIcon />
        <span>本月还没有记账哦，继续保持省钱！</span>
      </p>
    )
  }

  const categoryColor = deepenMacaron(
    getCategoryColor(monthInsight.topCategory),
  )

  if (monthInsight.kind === 'mom') {
    const down = monthInsight.momDeltaPct < 0
    const flat = monthInsight.momDeltaPct === 0
    const absPct = Math.abs(monthInsight.momDeltaPct)
    return (
      <p className={rowClass}>
        <SparklesIcon />
        <span>
          本月
          <span style={{ color: categoryColor }}>
            【{monthInsight.topCategory}】
          </span>
          占比最高（{monthInsight.topSharePct}%），
          {flat
            ? '总花销与上月持平。'
            : down
              ? `总花销比上月减少了 ${absPct}%。`
              : `总花销比上月增加了 ${absPct}%。`}
        </span>
      </p>
    )
  }

  const totalText = formatAmountWithCurrency(
    monthInsight.total,
    monthInsight.currency,
    currencyMode,
  )

  return (
    <p className={rowClass}>
      <SparklesIcon />
      <span>
        本月
        <span style={{ color: categoryColor }}>
          【{monthInsight.topCategory}】
        </span>
        花得最多，共计 {totalText}。
      </span>
    </p>
  )
}
