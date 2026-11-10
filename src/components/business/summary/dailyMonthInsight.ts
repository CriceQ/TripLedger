/**
 * @file summary/dailyMonthInsight — 日常行程「月度小结」纯计算
 * @description
 * 仅行程名含「日常」时使用。找占比最高分类，并尝试与上月同名行程做环比。
 */
import type { Category, Expense } from '@/types'
import { sumToBase } from '@/utils/fx'
import { summarize } from '@/components/business/summary/summaryModel'

export type DailyMonthInsight =
  | { kind: 'empty' }
  | {
      kind: 'solo'
      topCategory: Category
      total: number
      currency: string
    }
  | {
      kind: 'mom'
      topCategory: Category
      topSharePct: number
      /** 相对上月变化百分比（取整）；正=增加，负=减少 */
      momDeltaPct: number
    }

/**
 * @description 是否展示日常月度小结（旅行行程一律否）。
 */
export function shouldShowDailyMonthInsight(tripName: string): boolean {
  return tripName.trim().includes('日常')
}

/**
 * @description 由「…2026年11月日常」推出上月同结构行程名；解析失败返回 null。
 */
export function previousDailyTripName(tripName: string): string | null {
  // 兼容错误叠名：取最后一段「YYYY年M月日常」
  const matches = [
    ...tripName.trim().matchAll(/(\d{4})年(\d{1,2})月日常/g),
  ]
  if (matches.length === 0) return null
  const last = matches[matches.length - 1]
  const place = tripName
    .trim()
    .slice(0, matches[0].index ?? 0)
    .replace(/(\d{4}年\d{1,2}月)(日常)?/g, '')
    .trim()
  let year = Number(last[1])
  let month = Number(last[2])
  if (!Number.isFinite(year) || !Number.isFinite(month)) return null
  month -= 1
  if (month < 1) {
    month = 12
    year -= 1
  }
  const period = `${year}年${month}月日常`
  return place ? `${place}${period}` : period
}

/**
 * @description 优先基准币合计；缺汇率且币种单一时回落该币种合计；否则 null。
 */
function comparableTotal(
  rows: readonly Expense[],
  baseCurrency: string,
  rates: Record<string, number>,
): { amount: number; currency: string } | null {
  if (rows.length === 0) return { amount: 0, currency: baseCurrency }
  const inBase = sumToBase(rows, baseCurrency, rates)
  if (inBase != null) return { amount: inBase, currency: baseCurrency }

  const currencies = new Set(
    rows.map((row) => row.currency.trim().toUpperCase() || 'CNY'),
  )
  if (currencies.size !== 1) return null
  const currency = [...currencies][0]
  const amount = rows.reduce((sum, row) => sum + row.amount, 0)
  return { amount, currency }
}

/**
 * @description 生成本月日常小结数据；无花销返回 empty。
 * @param currentExpenses 当前日常行程账单
 * @param previousExpenses 上月同名日常行程账单（无则空数组）
 */
export function buildDailyMonthInsight(
  currentExpenses: readonly Expense[],
  previousExpenses: readonly Expense[],
  baseCurrency: string,
  rates: Record<string, number>,
): DailyMonthInsight {
  if (currentExpenses.length === 0) return { kind: 'empty' }

  const primary = summarize([...currentExpenses])[0]
  if (!primary || primary.total <= 0 || primary.byCategory.length === 0) {
    return { kind: 'empty' }
  }

  let topCategory = primary.byCategory[0].category
  let topTotal = primary.byCategory[0].total
  for (const row of primary.byCategory) {
    if (row.total > topTotal) {
      topTotal = row.total
      topCategory = row.category
    }
  }
  const topSharePct = Math.round((topTotal / primary.total) * 100)

  const current = comparableTotal(currentExpenses, baseCurrency, rates)
  const previous = comparableTotal(previousExpenses, baseCurrency, rates)

  if (
    current &&
    previous &&
    previous.amount > 0 &&
    current.currency === previous.currency
  ) {
    const raw = ((current.amount - previous.amount) / previous.amount) * 100
    const momDeltaPct = Math.round(raw)
    return {
      kind: 'mom',
      topCategory,
      topSharePct,
      momDeltaPct,
    }
  }

  return {
    kind: 'solo',
    topCategory,
    total: current?.amount ?? primary.total,
    currency: current?.currency ?? primary.currency,
  }
}

export type DailyDayInsight =
  | { kind: 'empty' }
  | {
      kind: 'solo'
      topCategory: Category
      total: number
      currency: string
    }

/**
 * @description 单日支出 Top1 分类；无支出返回 empty。
 */
export function buildDailyDayInsight(
  dayExpenses: readonly Expense[],
): DailyDayInsight {
  const onlyExpense = dayExpenses.filter(
    (row) => row.transactionType !== 'income',
  )
  if (onlyExpense.length === 0) return { kind: 'empty' }
  const primary = summarize([...onlyExpense], 'expense')[0]
  if (!primary || primary.total <= 0 || primary.byCategory.length === 0) {
    return { kind: 'empty' }
  }
  let topCategory = primary.byCategory[0].category
  let topTotal = primary.byCategory[0].total
  for (const row of primary.byCategory) {
    if (row.total > topTotal) {
      topTotal = row.total
      topCategory = row.category
    }
  }
  return {
    kind: 'solo',
    topCategory,
    total: topTotal,
    currency: primary.currency,
  }
}
