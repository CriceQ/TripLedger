import type { Expense } from '@/types'

/**
 * 账单按日期、时间从新到旧排列，供列表、实时事件和导入结果共用。
 */
export function sortExpenses(list: Expense[]): Expense[] {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    // 没有 time 时按空串比较，避免 undefined 参与排序得到 NaN，把同日记录打乱。
    return (a.time || '') < (b.time || '') ? 1 : -1
  })
}

/**
 * 记一笔页当前行程的概览：展示名、笔数、按币种合计。
 */
export type TripOverview = {
  name: string
  count: number
  totals: { currency: string; amount: number }[]
}

/**
 * 行程胶囊用的短标题：去掉结尾的「YYYY年M月」，连续竖线压成空格。
 */
export function tripDisplayName(name: string) {
  return (
    name
      .replace(/(\d{4}年\d{1,2}月)$/, '')
      .replace(/\|+/g, ' ')
      .replace(/\s+/g, ' ')
      // 清洗后若变成空串，回退原名，避免胶囊标题空白。
      .trim() || name
  )
}

/**
 * 从当前账本的账单里抽出指定行程的笔数和分币种合计。
 * 没有行程名时返回 null，记一笔页就不渲染概览条。
 */
export function buildTripOverview(
  expenses: Expense[],
  tripName: string | null,
): TripOverview | null {
  const trip = tripName?.trim()
  // 空白行程名视为未选择，调用方得到 null 而不是一张 0 笔的空卡片。
  if (!trip) return null
  const list = expenses.filter((expense) => expense.tripName.trim() === trip)
  const byCurrency = new Map<string, number>()
  for (const expense of list) {
    byCurrency.set(
      expense.currency,
      // 该币种第一次出现时 Map 里没有键，从 0 开始累加。
      (byCurrency.get(expense.currency) ?? 0) + expense.amount,
    )
  }
  const totals = [...byCurrency.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => {
      // 人民币固定排在其它币种前面，其余按金额从高到低，国内出行先看本位币。
      if (a.currency === 'CNY') return -1
      if (b.currency === 'CNY') return 1
      return b.amount - a.amount
    })
  return {
    name: tripDisplayName(trip),
    count: list.length,
    totals,
  }
}
