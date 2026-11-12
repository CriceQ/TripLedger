/**
 * @file 日常统计 · 服务端聚合 → 图表数据（前端折汇）
 */
import type { BreakdownRow } from '@/components/business/summary/DailyExpenseBreakdown'
import type { MonthCompareRow } from '@/components/business/summary/dailyMonthCompareModel'
import {
  currentYearMonthKey,
  monthKeyToLabel,
} from '@/components/business/summary/dailyMonthCompareModel'
import type { DailyHeatmapData } from '@/components/business/summary/dailyHeatmapModel'
import type { DailySummaryPayload } from '@/api/stats/dailySummary'
import type { Category } from '@/types'
import { listMonthKeysInRange, type DateRange } from '@/utils/dailyLedger'
import { sumCurrencyMapToBase } from '@/utils/crossSpaceStats'

export type DailyServerChartBundle = {
  expenseTotal: number
  incomeTotal: number
  balance: number
  currency: string
  /** 区间支出笔数 */
  expenseCount: number
  /** 区间收入笔数 */
  incomeCount: number
  /** 支出 + 收入笔数 */
  totalCount: number
  skippedMissingRate: boolean
  expenseBreakdown: BreakdownRow[]
  incomeBreakdown: BreakdownRow[]
  monthRows: MonthCompareRow[]
  heatExpense?: DailyHeatmapData
  heatIncome?: DailyHeatmapData
}

function categoryBreakdown(
  byCategory: Record<string, Record<string, number>> | undefined,
  baseCurrency: string,
  rates: Record<string, number>,
): { rows: BreakdownRow[]; skipped: boolean } {
  const rows: BreakdownRow[] = []
  let skipped = false
  for (const [category, map] of Object.entries(byCategory ?? {})) {
    const { total, skipped: miss } = sumCurrencyMapToBase(
      map,
      baseCurrency,
      rates,
    )
    if (miss) skipped = true
    if (total <= 0) continue
    rows.push({ category: category as Category, total })
  }
  rows.sort((a, b) => b.total - a.total)
  return { rows, skipped }
}

/**
 * @description 服务端 daily-summary + 汇率 → 图表可直接消费的结构
 */
export function buildDailyServerChartBundle(
  payload: DailySummaryPayload,
  range: Pick<DateRange, 'start' | 'end'>,
  baseCurrency: string,
  rates: Record<string, number>,
  now = new Date(),
): DailyServerChartBundle {
  const expense = sumCurrencyMapToBase(
    payload.expenseByCurrency,
    baseCurrency,
    rates,
  )
  const income = sumCurrencyMapToBase(
    payload.incomeByCurrency,
    baseCurrency,
    rates,
  )
  const expenseCat = categoryBreakdown(
    payload.expenseByCategory,
    baseCurrency,
    rates,
  )
  const incomeCat = categoryBreakdown(
    payload.incomeByCategory,
    baseCurrency,
    rates,
  )

  let skipped =
    expense.skipped || income.skipped || expenseCat.skipped || incomeCat.skipped

  const keys = listMonthKeysInRange(range)
  const keySet = new Set(keys)
  const currentKey = currentYearMonthKey(now)
  const crossYear =
    keys.length > 1 && keys[0].slice(0, 4) !== keys[keys.length - 1].slice(0, 4)
  const monthMap = new Map(
    (payload.monthly ?? []).map((row) => [row.month, row]),
  )

  const monthRows: MonthCompareRow[] = keys.map((key) => {
    const bucket = monthMap.get(key)
    const exp = sumCurrencyMapToBase(
      bucket?.expenseByCurrency,
      baseCurrency,
      rates,
    )
    const inn = sumCurrencyMapToBase(
      bucket?.incomeByCurrency,
      baseCurrency,
      rates,
    )
    if (exp.skipped || inn.skipped) skipped = true
    // 仅保留区间内月；服务端多返回的忽略
    if (!keySet.has(key)) {
      /* unreachable for keys from range */
    }
    return {
      key,
      label: monthKeyToLabel(key, crossYear),
      expenseTotal: exp.total,
      incomeTotal: inn.total,
      currency: baseCurrency,
      isCurrent: key === currentKey,
    }
  })

  let heatExpense: DailyHeatmapData | undefined
  let heatIncome: DailyHeatmapData | undefined
  if (payload.daily && payload.daily.length > 0) {
    const byDayExpense: Record<string, number> = {}
    const byDayIncome: Record<string, number> = {}
    for (const day of payload.daily) {
      const exp = sumCurrencyMapToBase(
        day.expenseByCurrency,
        baseCurrency,
        rates,
      )
      const inn = sumCurrencyMapToBase(day.incomeByCurrency, baseCurrency, rates)
      if (exp.skipped || inn.skipped) skipped = true
      if (exp.total > 0) byDayExpense[day.date] = exp.total
      if (inn.total > 0) byDayIncome[day.date] = inn.total
    }
    const start = range.start.slice(0, 7)
    const [yText, mText] = /^\d{4}-\d{2}$/.test(start)
      ? start.split('-')
      : [String(now.getFullYear()), String(now.getMonth() + 1)]
    const year = Number(yText)
    const month = Number(mText)
    heatExpense = {
      byDay: byDayExpense,
      currency: baseCurrency,
      initialYear: year,
      initialMonth: month,
    }
    heatIncome = {
      byDay: byDayIncome,
      currency: baseCurrency,
      initialYear: year,
      initialMonth: month,
    }
  }

  const expenseCount = Math.max(0, Math.floor(Number(payload.expenseCount) || 0))
  const incomeCount = Math.max(0, Math.floor(Number(payload.incomeCount) || 0))
  const totalCount = Math.max(
    0,
    Math.floor(Number(payload.totalCount) || expenseCount + incomeCount),
  )

  return {
    expenseTotal: expense.total,
    incomeTotal: income.total,
    balance: income.total - expense.total,
    currency: baseCurrency,
    expenseCount,
    incomeCount,
    totalCount,
    skippedMissingRate: skipped,
    expenseBreakdown: expenseCat.rows,
    incomeBreakdown: incomeCat.rows,
    monthRows,
    heatExpense,
    heatIncome,
  }
}
