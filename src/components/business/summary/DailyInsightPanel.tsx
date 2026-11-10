/**
 * @file 日常账本 · 汇总洞察单槽切换
 * @description
 * 环形支出构成 / 日历热力图二选一，同高区域交叉淡入淡出，
 * 绝不上下并排拉长页面。
 */
import { useEffect, useState } from 'react'
import DailyExpenseBreakdown, {
  type BreakdownRow,
} from '@/components/business/summary/DailyExpenseBreakdown'
import DailyHeatmap from '@/components/business/summary/DailyHeatmap'
import type { Expense } from '@/types'
import type { CurrencyDisplayMode } from '@/utils/currencyDisplay'

export type DailyInsightView = 'pie' | 'heat'

type Props = {
  view: DailyInsightView
  rows: BreakdownRow[]
  total: number
  currency: string
  currencyMode: CurrencyDisplayMode
  onSelectCategory: (category: string) => void
  /** 热力图用：本行程全部账单 */
  expenses: Expense[]
  selectedDay: string
  onSelectDay: (isoDay: string) => void
}

/** @description 单槽交叉淡入：环形 / 日历永不并排 */
export default function DailyInsightPanel({
  view,
  rows,
  total,
  currency,
  currencyMode,
  onSelectCategory,
  expenses,
  selectedDay,
  onSelectDay,
}: Props) {
  // 离场后短暂保留 DOM，方便 opacity 过渡
  const [mounted, setMounted] = useState<DailyInsightView>(view)

  useEffect(() => {
    if (view === mounted) return
    const timer = window.setTimeout(() => setMounted(view), 180)
    return () => window.clearTimeout(timer)
  }, [view, mounted])

  const showPie = view === 'pie' || mounted === 'pie'
  const showHeat = view === 'heat' || mounted === 'heat'

  return (
    <div className="relative mt-3 min-h-[200px]">
      {showPie ? (
        <div
          className={`transition-opacity duration-200 ease-out ${
            view === 'pie'
              ? 'relative z-10 opacity-100'
              : 'pointer-events-none absolute inset-x-0 top-0 z-0 opacity-0'
          }`}
          aria-hidden={view !== 'pie'}
        >
          <DailyExpenseBreakdown
            rows={rows}
            total={total}
            currency={currency}
            currencyMode={currencyMode}
            onSelectCategory={onSelectCategory}
            compact
          />
        </div>
      ) : null}

      {showHeat ? (
        <div
          className={`transition-opacity duration-200 ease-out ${
            view === 'heat'
              ? 'relative z-10 opacity-100'
              : 'pointer-events-none absolute inset-x-0 top-0 z-0 opacity-0'
          }`}
          aria-hidden={view !== 'heat'}
        >
          <DailyHeatmap
            expenses={expenses}
            selectedDay={selectedDay}
            onSelectDay={onSelectDay}
            embedded
          />
        </div>
      ) : null}
    </div>
  )
}
