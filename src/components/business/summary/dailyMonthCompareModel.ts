/**
 * @file 日常账本 · 月度收支对比数据
 * @description 严格按全局 dateRange 内的自然月聚合；缺月补 0。
 */
import type { Expense } from '@/types'
import {
  isDateInRange,
  listMonthKeysInRange,
  type DateRange,
} from '@/utils/dailyLedger'

export type MonthCompareRow = {
  /** YYYY-MM */
  key: string
  /** 展示用「06月」；跨年时「26年06月」 */
  label: string
  expenseTotal: number
  incomeTotal: number
  currency: string
  isCurrent: boolean
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** @description 本地今天所在年月 */
export function currentYearMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`
}

/**
 * @description 生成含本月在内的近 N 个自然月键（旧→新）
 */
export function listRecentMonthKeys(
  count: number,
  now = new Date(),
): string[] {
  const keys: string[] = []
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    keys.push(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`)
  }
  return keys
}

/** @description YYYY-MM → 06月；跨年集合用「26年06月」 */
export function monthKeyToLabel(key: string, crossYear = false): string {
  const match = /^(\d{4})-(\d{2})$/.exec(key)
  if (!match) return key
  const month = Number(match[2])
  if (!crossYear) return `${month}月`
  return `${String(match[1]).slice(2)}年${month}月`
}

/**
 * @description 按全局时间范围聚合月度对比行（唯一合法入口）。
 */
export function buildMonthCompareRowsInRange(
  ledgerExpenses: readonly Expense[],
  range: Pick<DateRange, 'start' | 'end'>,
  now = new Date(),
): MonthCompareRow[] {
  const keys = listMonthKeysInRange(range)
  if (keys.length === 0) return []
  const keySet = new Set(keys)
  const currentKey = currentYearMonthKey(now)
  const crossYear = keys[0].slice(0, 4) !== keys[keys.length - 1].slice(0, 4)
  const expenseByMonth = new Map<string, number>()
  const incomeByMonth = new Map<string, number>()
  let currency = 'CNY'

  for (const row of ledgerExpenses) {
    if (!isDateInRange(row.date, range)) continue
    const key = row.date.slice(0, 7)
    if (!keySet.has(key)) continue
    const amount = Number(row.amount) || 0
    if (row.currency?.trim()) currency = row.currency.trim()
    if (row.transactionType === 'income') {
      incomeByMonth.set(key, (incomeByMonth.get(key) ?? 0) + amount)
    } else {
      expenseByMonth.set(key, (expenseByMonth.get(key) ?? 0) + amount)
    }
  }

  // 高亮：区间含本月则高亮本月，否则高亮区间末月
  const highlightKey = keySet.has(currentKey)
    ? currentKey
    : keys[keys.length - 1]

  return keys.map((key) => ({
    key,
    label: monthKeyToLabel(key, crossYear),
    expenseTotal: expenseByMonth.get(key) ?? 0,
    incomeTotal: incomeByMonth.get(key) ?? 0,
    currency,
    isCurrent: key === highlightKey,
  }))
}

/**
 * @deprecated 请用 buildMonthCompareRowsInRange；保留兼容近半年默认。
 */
export function buildMonthCompareRows(
  ledgerExpenses: readonly Expense[],
  months = 6,
  now = new Date(),
): MonthCompareRow[] {
  const keys = listRecentMonthKeys(months, now)
  const [endY, endM] = keys[keys.length - 1].split('-').map(Number)
  const endDay = new Date(endY, endM, 0).getDate()
  return buildMonthCompareRowsInRange(
    ledgerExpenses,
    {
      start: `${keys[0]}-01`,
      end: `${keys[keys.length - 1]}-${pad2(endDay)}`,
    },
    now,
  )
}
