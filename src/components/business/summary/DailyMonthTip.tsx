/**
 * @file 日常行程月度小结一行文案
 * @description 挂在汇总卡金额/分类区下方；分类名用马卡龙深色，无 Emoji、不加粗。
 */
import { useMemo } from 'react'
import type { Expense } from '@/types'
import { deepenMacaron } from '@/components/business/summary/summaryModel'
import {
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
}: DailyMonthTipProps) {
  const currencyMode = useCurrencyDisplayMode()
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()

  const insight = useMemo(() => {
    if (!shouldShowDailyMonthInsight(tripName)) return null
    const prevName = previousDailyTripName(tripName)
    const previousExpenses = prevName
      ? ledgerExpenses.filter((row) => row.tripName.trim() === prevName)
      : []
    return buildDailyMonthInsight(expenses, previousExpenses, baseCurrency, rates)
  }, [tripName, expenses, ledgerExpenses, baseCurrency, rates])

  if (!insight) return null

  const rowClass =
    'flex items-start gap-1.5 text-[11px] font-light leading-relaxed text-[#64748b]'

  if (insight.kind === 'empty') {
    return (
      <p className={rowClass}>
        <SparklesIcon />
        <span>本月还没有记账哦，继续保持省钱！</span>
      </p>
    )
  }

  const categoryColor = deepenMacaron(getCategoryColor(insight.topCategory))

  if (insight.kind === 'mom') {
    const down = insight.momDeltaPct < 0
    const flat = insight.momDeltaPct === 0
    const absPct = Math.abs(insight.momDeltaPct)
    return (
      <p className={rowClass}>
        <SparklesIcon />
        <span>
          本月
          <span style={{ color: categoryColor }}>【{insight.topCategory}】</span>
          占比最高（{insight.topSharePct}%），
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
    insight.total,
    insight.currency,
    currencyMode,
  )

  return (
    <p className={rowClass}>
      <SparklesIcon />
      <span>
        本月
        <span style={{ color: categoryColor }}>【{insight.topCategory}】</span>
        花得最多，共计 {totalText}。
      </span>
    </p>
  )
}
