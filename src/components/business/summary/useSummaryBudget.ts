/**
 * @file 汇总卡预算进度派生
 */
import { useMemo } from 'react'
import type { Expense } from '@/types'
import { sumToBase } from '@/utils/fx'
import { budgetBarTone, type BudgetMeta } from '@/components/business/summary/summaryModel'

/**
 * @description 整趟行程折算到基准币后与预算比较；逻辑与拆分前一致。
 */
export function useSummaryBudget(args: {
  isAll: boolean
  budget: number | null
  expenses: Expense[]
  baseCurrency: string
  rates: Record<string, number>
}): BudgetMeta | null {
  const { isAll, budget, expenses, baseCurrency, rates } = args
  return useMemo(() => {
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
}
