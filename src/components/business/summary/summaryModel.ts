/**
 * @file 汇总卡纯函数与图表辅助（无 React 状态）
 */
import type { Category, Expense, TransactionType } from '@/types'
import { CATEGORIES, CURRENCIES, INCOME_CATEGORIES } from '@/types'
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

/** 日常账本：分币种收入 / 支出 / 结余 */
export type DailyMoneySummary = {
  currency: string
  incomeTotal: number
  expenseTotal: number
  balance: number
  incomeCount: number
  expenseCount: number
  count: number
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
  'rounded-2xl border border-hairline/40 bg-paper shadow-paper-sm'

/**
 * @description 把马卡龙色略加深，作折线金额标签，仍与分类圆点同色系
 */
export function deepenMacaron(hex: string): string {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim())
  if (!match) return '#4a5568' // theme.ink
  const deepen = (channel: string) =>
    Math.max(0, Math.round(Number.parseInt(channel, 16) * 0.72))
      .toString(16)
      .padStart(2, '0')
  return `#${deepen(match[1])}${deepen(match[2])}${deepen(match[3])}`
}

function isIncomeRow(expense: Expense): boolean {
  return expense.transactionType === 'income'
}

/** @description 按收支类型过滤；缺省 / 非法按支出 */
export function filterByTransactionType(
  expenses: Expense[],
  type: TransactionType,
): Expense[] {
  if (type === 'income') return expenses.filter(isIncomeRow)
  return expenses.filter((row) => !isIncomeRow(row))
}

function categoryOrderFor(mode: 'expense' | 'income' | 'all'): readonly Category[] {
  if (mode === 'income') return INCOME_CATEGORIES
  if (mode === 'expense') return CATEGORIES
  const extra = INCOME_CATEGORIES.filter(
    (name) => !(CATEGORIES as readonly string[]).includes(name),
  )
  return [...CATEGORIES, ...extra]
}

function orderCurrencies(keys: Iterable<string>): string[] {
  const set = new Set(keys)
  return [
    ...CURRENCIES.filter((currency) => set.has(currency)),
    ...[...set].filter(
      (currency) => !(CURRENCIES as readonly string[]).includes(currency),
    ),
  ]
}

/**
 * @description 将账单聚合成「币种 → 分类」
 * @param mode expense=只算支出（默认总支出）；income=只算收入；all=混算（兼容旧调用）
 */
export function summarize(
  expenses: Expense[],
  mode: 'expense' | 'income' | 'all' = 'expense',
): CurrencySummary[] {
  const filtered =
    mode === 'all'
      ? expenses
      : filterByTransactionType(expenses, mode === 'income' ? 'income' : 'expense')

  const totals = new Map<string, Map<Category, number>>()
  const counts = new Map<string, number>()

  for (const expense of filtered) {
    const byCategory = totals.get(expense.currency) ?? new Map<Category, number>()
    byCategory.set(
      expense.category,
      (byCategory.get(expense.category) ?? 0) + expense.amount,
    )
    totals.set(expense.currency, byCategory)
    counts.set(expense.currency, (counts.get(expense.currency) ?? 0) + 1)
  }

  const ordered = orderCurrencies(totals.keys())
  const categoryOrder = categoryOrderFor(mode)

  return ordered.map((currency) => {
    const byCategory = totals.get(currency) ?? new Map<Category, number>()
    const rows = categoryOrder.flatMap((category) => {
      const total = byCategory.get(category) ?? 0
      return total === 0 ? [] : [{ category, total }]
    })
    // 白名单外的脏分类仍展示，避免金额 silently 丢失
    for (const [category, total] of byCategory) {
      if (total <= 0) continue
      if (rows.some((row) => row.category === category)) continue
      rows.push({ category, total })
    }
    const total = rows.reduce((sum, row) => sum + row.total, 0)
    return {
      currency,
      total,
      count: counts.get(currency) ?? 0,
      byCategory: rows,
    }
  })
}

/**
 * @description 日常账本：分币种算收入、支出与结余（结余 = 收入 − 支出）
 */
export function summarizeDailyMoney(expenses: Expense[]): DailyMoneySummary[] {
  type Acc = {
    incomeTotal: number
    expenseTotal: number
    incomeCount: number
    expenseCount: number
  }
  const byCurrency = new Map<string, Acc>()

  for (const expense of expenses) {
    const acc = byCurrency.get(expense.currency) ?? {
      incomeTotal: 0,
      expenseTotal: 0,
      incomeCount: 0,
      expenseCount: 0,
    }
    if (isIncomeRow(expense)) {
      acc.incomeTotal += expense.amount
      acc.incomeCount += 1
    } else {
      acc.expenseTotal += expense.amount
      acc.expenseCount += 1
    }
    byCurrency.set(expense.currency, acc)
  }

  return orderCurrencies(byCurrency.keys()).map((currency) => {
    const acc = byCurrency.get(currency) ?? {
      incomeTotal: 0,
      expenseTotal: 0,
      incomeCount: 0,
      expenseCount: 0,
    }
    return {
      currency,
      incomeTotal: acc.incomeTotal,
      expenseTotal: acc.expenseTotal,
      balance: acc.incomeTotal - acc.expenseTotal,
      incomeCount: acc.incomeCount,
      expenseCount: acc.expenseCount,
      count: acc.incomeCount + acc.expenseCount,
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
  // bar/text：ink / ink-soft（图表 SVG 需字面色值）
  return { bar: '#4a5568', text: '#64748b', over: false }
}
