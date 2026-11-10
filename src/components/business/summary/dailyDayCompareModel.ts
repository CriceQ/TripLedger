/**
 * @file 日常账本 · 每日金额对比数据
 * @description 严格按全局 dateRange 逐日生成序列；零日占位、TopN 金额标签。
 */
import type { Expense } from '@/types'
import {
  buildDailyMoneyHeatmap,
  type MoneyMode,
} from '@/components/business/summary/dailyHeatmapModel'
import {
  isDateInRange,
  listIsoDaysInRange,
  parseIsoDay,
  type DateRange,
} from '@/utils/dailyLedger'

export type DayCompareRow = {
  /** YYYY-MM-DD */
  key: string
  /** X 轴「5」或「11/5」 */
  label: string
  /** 真实支出 */
  amount: number
  /** 柱高（零日用 stub） */
  barValue: number
  currency: string
  /** 是否本月支出 Top N（用于 LabelList） */
  showLabel: boolean
}

/**
 * @description 按全局时间范围生成每日对比行（唯一合法入口）。
 */
export function buildDayCompareRowsInRange(
  expenses: readonly Expense[],
  range: Pick<DateRange, 'start' | 'end'>,
  topLabelCount = 3,
  mode: MoneyMode = 'expense',
): {
  rows: DayCompareRow[]
  year: number
  month: number
  currency: string
  peakDay: string
} {
  const scoped = expenses.filter((row) => isDateInRange(row.date, range))
  const data = buildDailyMoneyHeatmap([...scoped], mode)
  const { byDay, currency } = data
  const days = listIsoDaysInRange(range)
  const start = parseIsoDay(range.start)
  const end = parseIsoDay(range.end)
  const crossMonth =
    !!start &&
    !!end &&
    (start.year !== end.year || start.month !== end.month)

  const amounts = days.map((key) => byDay[key] ?? 0)
  const maxExpense = Math.max(0, ...amounts)
  const stub = maxExpense > 0 ? Math.max(maxExpense * 0.03, 1) : 1

  const sortedUnique = [...new Set(amounts.filter((n) => n > 0))].sort(
    (a, b) => b - a,
  )
  const topSet = new Set(sortedUnique.slice(0, topLabelCount))

  const rows: DayCompareRow[] = []
  let peakDay = days[0] ?? range.start
  let peakAmount = -1

  for (const key of days) {
    const amount = byDay[key] ?? 0
    if (amount > peakAmount) {
      peakAmount = amount
      peakDay = key
    }
    const parsed = parseIsoDay(key)
    const label = crossMonth
      ? `${parsed?.month ?? ''}/${parsed?.day ?? ''}`
      : String(parsed?.day ?? '')
    rows.push({
      key,
      label,
      amount,
      barValue: amount > 0 ? amount : stub,
      currency,
      showLabel: amount > 0 && topSet.has(amount),
    })
  }

  return {
    rows,
    year: start?.year ?? data.initialYear,
    month: start?.month ?? data.initialMonth,
    currency,
    peakDay,
  }
}

/**
 * @deprecated 请用 buildDayCompareRowsInRange
 */
export function buildDayCompareRows(
  expenses: readonly Expense[],
  topLabelCount = 3,
  mode: MoneyMode = 'expense',
): {
  rows: DayCompareRow[]
  year: number
  month: number
  currency: string
  peakDay: string
} {
  const data = buildDailyMoneyHeatmap([...expenses], mode)
  const { initialYear: year, initialMonth: month } = data
  const lastDay = new Date(year, month, 0).getDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  return buildDayCompareRowsInRange(
    expenses,
    {
      start: `${year}-${pad(month)}-01`,
      end: `${year}-${pad(month)}-${pad(lastDay)}`,
    },
    topLabelCount,
    mode,
  )
}

/** @description 「11月5日」 */
export function formatDayCompareLabel(isoDay: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay)
  if (!match) return isoDay
  return `${Number(match[2])}月${Number(match[3])}日`
}

/**
 * @description Y 轴金额缩写：≥1000 → `1k` / `2.5k`；否则原样整数。
 */
export function formatDayAxisTick(value: number): string {
  if (!Number.isFinite(value)) return ''
  if (value >= 1000) {
    const k = Math.round((value / 1000) * 10) / 10
    return `${parseFloat(k.toFixed(1))}k`
  }
  return String(Math.round(value))
}
