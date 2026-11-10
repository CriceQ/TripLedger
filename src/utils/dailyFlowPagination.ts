/**
 * @file 日常流水瀑布分页纯函数
 * @description 供 useDailyFlowExpenses 复用，避免 Hook 文件堆辅助逻辑。
 */
import type { Expense } from '@/types'
import {
  parseMonthKey,
  type MonthKey,
} from '@/utils/dailyFlow'
import { DATE_RANGE_YEAR_MIN } from '@/utils/dailyLedger'

/** 单次触底最多跳过的空月 */
export const MAX_EMPTY_MONTH_SKIPS = 36

/** @description 追加页去重合并（同 id 以后到为准） */
export function mergeExpensesById(
  prev: Expense[],
  incoming: Expense[],
): Expense[] {
  if (incoming.length === 0) return prev
  const map = new Map<string, Expense>()
  for (const row of prev) map.set(row.id, row)
  for (const row of incoming) map.set(row.id, row)
  return [...map.values()]
}

/** @description 年份不低于统计下限，避免无界往前探 */
export function monthKeyAllowed(key: MonthKey): boolean {
  const parsed = parseMonthKey(key)
  if (!parsed) return false
  return parsed.year >= DATE_RANGE_YEAR_MIN
}

/** @description 从已加载账单按出现顺序提取月份键 */
export function collectLoadedMonthKeys(
  expenses: readonly Expense[],
): MonthKey[] {
  const keys: MonthKey[] = []
  const seen = new Set<string>()
  for (const row of expenses) {
    const key = row.date.slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(key) || seen.has(key)) continue
    seen.add(key)
    keys.push(key)
  }
  return keys
}
