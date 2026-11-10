/**
 * @file 日常账本 · 流水按月瀑布工具
 * @description 月份键、上月推进、按月分组；供流水 Tab 无限加载。
 */
import type { Expense } from '@/types'
import { rangeForYearMonth, type DateRange } from '@/utils/dailyLedger'
import { sortExpenses } from '@/utils/tripOverview'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** YYYY-MM */
export type MonthKey = string

export type FlowMonthSection = {
  key: MonthKey
  label: string
  range: DateRange
  expenses: Expense[]
}

/** @description 本地年月 → YYYY-MM */
export function toMonthKey(year: number, month: number): MonthKey {
  return `${year}-${pad2(month)}`
}

/** @description 解析 YYYY-MM */
export function parseMonthKey(
  key: MonthKey,
): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(key)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  if (!Number.isFinite(year) || month < 1 || month > 12) return null
  return { year, month }
}

/** @description 展示「2026年11月」 */
export function formatMonthKeyLabel(key: MonthKey): string {
  const parsed = parseMonthKey(key)
  if (!parsed) return key
  return `${parsed.year}年${parsed.month}月`
}

/** @description 当前自然月键 */
export function currentMonthKey(now = new Date()): MonthKey {
  return toMonthKey(now.getFullYear(), now.getMonth() + 1)
}

/** @description 上一自然月 */
export function prevMonthKey(key: MonthKey): MonthKey | null {
  const parsed = parseMonthKey(key)
  if (!parsed) return null
  const date = new Date(parsed.year, parsed.month - 2, 1)
  return toMonthKey(date.getFullYear(), date.getMonth() + 1)
}

/** @description 账单所在月键 */
export function expenseMonthKey(expense: Expense): MonthKey {
  return expense.date.slice(0, 7)
}

/** @description 账本内最早有账的月份；无账单则 null */
export function earliestExpenseMonthKey(
  expenses: readonly Expense[],
): MonthKey | null {
  let earliest = ''
  for (const row of expenses) {
    const key = expenseMonthKey(row)
    if (!/^\d{4}-\d{2}$/.test(key)) continue
    if (!earliest || key < earliest) earliest = key
  }
  return earliest || null
}

/** @description 该月是否有任意账单 */
export function monthHasExpenses(
  expenses: readonly Expense[],
  key: MonthKey,
): boolean {
  return expenses.some((row) => expenseMonthKey(row) === key)
}

/**
 * @description 从锚点月起往前取 loadedKeys 对应分区（已排序新→旧）。
 */
export function buildFlowMonthSections(
  expenses: readonly Expense[],
  monthKeys: readonly MonthKey[],
): FlowMonthSection[] {
  return monthKeys.map((key) => {
    const parsed = parseMonthKey(key)
    const range = parsed
      ? rangeForYearMonth(parsed.year, parsed.month)
      : { start: `${key}-01`, end: `${key}-28` }
    const rows = sortExpenses(
      expenses.filter((row) => expenseMonthKey(row) === key),
    )
    return {
      key,
      label: formatMonthKeyLabel(key),
      range,
      expenses: rows,
    }
  })
}

/**
 * @description 从当前最旧已载月再往前找下一个「有账单」的月；没有则 null。
 */
export function findNextOlderMonthWithData(
  expenses: readonly Expense[],
  oldestLoaded: MonthKey,
): MonthKey | null {
  const earliest = earliestExpenseMonthKey(expenses)
  if (!earliest) return null
  let cursor: MonthKey | null = oldestLoaded
  while (cursor) {
    const prev = prevMonthKey(cursor)
    if (!prev || prev < earliest) return null
    if (monthHasExpenses(expenses, prev)) return prev
    cursor = prev
  }
  return null
}
