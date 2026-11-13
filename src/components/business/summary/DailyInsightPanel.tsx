/**
 * @file 日常账本 · 汇总洞察单槽切换
 * @description
 * 构成 / 按日 / 月度三选一；按日 = 压缩热力 + 精简柱图，同槽交叉淡入。
 * moneyMode 切换支出 / 收入数据口径。
 */
import { useEffect, useState } from 'react'
import DailyByDayInsight, {
  type DayInsightGrain,
} from '@/components/business/summary/DailyByDayInsight'
import DailyExpenseBreakdown, {
  type BreakdownRow,
} from '@/components/business/summary/DailyExpenseBreakdown'
import DailyMonthCompare from '@/components/business/summary/DailyMonthCompare'
import type { MonthCompareRow } from '@/components/business/summary/dailyMonthCompareModel'
import type {
  DailyHeatmapData,
  MoneyMode,
} from '@/components/business/summary/dailyHeatmapModel'
import type { Expense } from '@/types'
import type { CurrencyDisplayMode } from '@/utils/currencyDisplay'
import type { DateRange } from '@/utils/dailyLedger'

export type DailyInsightView = 'pie' | 'day' | 'month'

type Props = {
  view: DailyInsightView
  rows: BreakdownRow[]
  total: number
  currency: string
  currencyMode: CurrencyDisplayMode
  onSelectCategory: (category: string) => void
  expenses: Expense[]
  ledgerExpenses: Expense[]
  /** 全局时间范围：所有子图聚合的唯一边界 */
  dateRange: DateRange
  selectedDay: string
  onSelectDay: (isoDay: string) => void
  dayGrain?: DayInsightGrain
  onDayGrainChange?: (grain: DayInsightGrain) => void
  selectedWeekStart?: string
  onSelectWeek?: (start: string, end: string) => void
  moneyMode?: MoneyMode
  /** 服务端月度行（优先） */
  serverMonthRows?: MonthCompareRow[] | null
  /** 月度对比用更宽区间的月行；有则不再回落到筛选区间 */
  trendMonthRows?: MonthCompareRow[] | null
  /** 月度柱默认高亮的 YYYY-MM */
  monthHighlightKey?: string
  onSelectMonth?: (monthKey: string) => void
  /** 服务端按日聚合（热力 / 柱共用，优先） */
  serverHeatData?: DailyHeatmapData | null
}

/** @description 单槽交叉淡入：构成 / 按日 / 月度 */
export default function DailyInsightPanel({
  view,
  rows,
  total,
  currency,
  currencyMode,
  onSelectCategory,
  expenses,
  ledgerExpenses,
  dateRange,
  selectedDay,
  onSelectDay,
  dayGrain,
  onDayGrainChange,
  selectedWeekStart = '',
  onSelectWeek,
  moneyMode = 'expense',
  serverMonthRows = null,
  trendMonthRows,
  monthHighlightKey = '',
  onSelectMonth,
  serverHeatData = null,
}: Props) {
  const [mounted, setMounted] = useState<DailyInsightView>(view)

  useEffect(() => {
    if (view === mounted) return
    const timer = window.setTimeout(() => setMounted(view), 180)
    return () => window.clearTimeout(timer)
  }, [view, mounted])

  function paneClass(active: boolean): string {
    return `transition-opacity duration-200 ease-out ${
      active
        ? 'relative z-10 opacity-100'
        : 'pointer-events-none absolute inset-x-0 top-0 z-0 opacity-0'
    }`
  }

  // 收入仅构成 / 月度，不挂载按日
  const allowDayCharts = moneyMode !== 'income'
  const showPie = view === 'pie' || mounted === 'pie'
  const showDay = allowDayCharts && (view === 'day' || mounted === 'day')
  const showMonth = view === 'month' || mounted === 'month'

  return (
    <div className="relative mt-3 min-h-[200px]">
      {showPie ? (
        <div className={paneClass(view === 'pie')} aria-hidden={view !== 'pie'}>
          <DailyExpenseBreakdown
            rows={rows}
            total={total}
            currency={currency}
            currencyMode={currencyMode}
            onSelectCategory={onSelectCategory}
            moneyMode={moneyMode}
            compact
          />
        </div>
      ) : null}

      {showDay ? (
        <div className={paneClass(view === 'day')} aria-hidden={view !== 'day'}>
          <DailyByDayInsight
            expenses={expenses}
            dateRange={dateRange}
            selectedDay={selectedDay}
            onSelectDay={onSelectDay}
            currencyMode={currencyMode}
            moneyMode={moneyMode}
            heatData={serverHeatData}
            expectedTotal={total}
            grain={dayGrain}
            onGrainChange={onDayGrainChange}
            selectedWeekStart={selectedWeekStart}
            onSelectWeek={onSelectWeek}
          />
        </div>
      ) : null}

      {showMonth ? (
        <div
          className={paneClass(view === 'month')}
          aria-hidden={view !== 'month'}
        >
          <DailyMonthCompare
            ledgerExpenses={ledgerExpenses}
            dateRange={dateRange}
            currencyMode={currencyMode}
            moneyMode={moneyMode}
            monthRows={
              trendMonthRows !== undefined ? trendMonthRows : serverMonthRows
            }
            useProvidedMonths={trendMonthRows !== undefined}
            highlightKey={monthHighlightKey}
            onMonthChange={onSelectMonth}
          />
        </div>
      ) : null}
    </div>
  )
}
