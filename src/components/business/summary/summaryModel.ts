/**
 * @file 汇总卡纯函数与图表辅助（无 React 状态）
 */
import type { Category, Expense } from '@/types'
import { CATEGORIES, CURRENCIES } from '@/types'
import type { SummaryChartType } from '@/lib/storage'

export const LINE_STROKE = '#64b5f6'
export const AREA_GRADIENT_ID = 'summaryCategoryArea'

export type ViewMode = SummaryChartType

export type CurrencySummary = {
  currency: string
  total: number
  count: number
  byCategory: { category: Category; total: number }[]
}

export type BudgetMeta = {
  ratio: number
  tone: { bar: string; text: string; over: boolean }
  remaining: number
  pct: number
  fillPct: number
  pendingRates: boolean
}

export type CategoryChartRow = {
  name: Category
  category: Category
  amount: number
  value: number
  fill: string
}

export const VIEW_ORDER: ViewMode[] = ['list', 'pie', 'line']

export const DASHBOARD_CARD =
  'rounded-2xl border border-[#e5e7eb] bg-[#fdfdfc] shadow-[0_2px_10px_rgba(0,0,0,0.04)]'

/**
 * @description 把马卡龙色略加深，作折线金额标签，仍与分类圆点同色系
 */
export function deepenMacaron(hex: string): string {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim())
  if (!match) return '#4a5568'
  const deepen = (channel: string) =>
    Math.max(0, Math.round(Number.parseInt(channel, 16) * 0.72))
      .toString(16)
      .padStart(2, '0')
  return `#${deepen(match[1])}${deepen(match[2])}${deepen(match[3])}`
}

/**
 * @description 将账单聚合成「币种 → 分类」
 */
export function summarize(expenses: Expense[]): CurrencySummary[] {
  const totals = new Map<string, Map<Category, number>>()
  const counts = new Map<string, number>()

  for (const expense of expenses) {
    const byCategory = totals.get(expense.currency) ?? new Map<Category, number>()
    byCategory.set(
      expense.category,
      (byCategory.get(expense.category) ?? 0) + expense.amount,
    )
    totals.set(expense.currency, byCategory)
    counts.set(expense.currency, (counts.get(expense.currency) ?? 0) + 1)
  }

  const ordered = [
    ...CURRENCIES.filter((currency) => totals.has(currency)),
    ...[...totals.keys()].filter(
      (currency) => !(CURRENCIES as readonly string[]).includes(currency),
    ),
  ]

  return ordered.map((currency) => {
    const byCategory = totals.get(currency) ?? new Map<Category, number>()
    const rows = CATEGORIES.flatMap((category) => {
      const total = byCategory.get(category) ?? 0
      return total === 0 ? [] : [{ category, total }]
    })
    const total = rows.reduce((sum, row) => sum + row.total, 0)
    return {
      currency,
      total,
      count: counts.get(currency) ?? 0,
      byCategory: rows,
    }
  })
}

/** 预算进度：≤80% 主题灰蓝，≤100% 橙，超支红 */
export function budgetBarTone(ratio: number): {
  bar: string
  text: string
  over: boolean
} {
  if (ratio > 1) {
    return { bar: '#ef4444', text: '#dc2626', over: true }
  }
  if (ratio > 0.8) {
    return { bar: '#f59e0b', text: '#b45309', over: false }
  }
  return { bar: '#4a5568', text: '#64748b', over: false }
}
