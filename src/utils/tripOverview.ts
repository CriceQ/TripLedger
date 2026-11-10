import type { Expense, SpaceType } from '@/types'
import type { ExpenseSortBy } from '@/lib/storage'

/** 同日比较用：空时间视为 00:00 */
function expenseTimeKey(time: string | undefined): string {
  const raw = (time ?? '').trim()
  return raw || '00:00'
}

/**
 * 账单按日期、时间从新到旧排列，供列表、实时事件和导入结果共用。
 */
export function sortExpenses(list: Expense[]): Expense[] {
  return sortExpensesBy(list, 'expense')
}

/**
 * @description 按消费时间或记录时间倒序排账单（仅影响明细列表展示）。
 */
export function sortExpensesBy(
  list: Expense[],
  sortBy: ExpenseSortBy,
): Expense[] {
  return [...list].sort((a, b) => {
    if (sortBy === 'created') {
      const ac = (a.created || '').trim()
      const bc = (b.created || '').trim()
      if (ac !== bc) {
        if (!ac) return 1
        if (!bc) return -1
        return ac < bc ? 1 : -1
      }
      return a.id < b.id ? 1 : -1
    }
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    const at = expenseTimeKey(a.time)
    const bt = expenseTimeKey(b.time)
    if (at !== bt) return at < bt ? 1 : -1
    return a.id < b.id ? 1 : -1
  })
}

/**
 * 记一笔页当前行程的概览：展示名、笔数、按币种合计。
 * 日常账本另附收入/支出/结余（主币种口径）。
 */
export type TripOverview = {
  name: string
  count: number
  totals: { currency: string; amount: number }[]
  /** 日常：主币种结余 = 收入 − 支出 */
  dailyBalance?: {
    currency: string
    income: number
    expense: number
    balance: number
  }
}

/**
 * 行程胶囊用的短标题：去掉结尾的「YYYY年M月(日常)?」，连续竖线压成空格。
 */
export function tripDisplayName(name: string) {
  return (
    name
      .replace(/(\d{4}年\d{1,2}月)(日常)?\s*$/g, '')
      .replace(/(\d{4}年\d{1,2}月)(日常)?\s*/g, '')
      .replace(/\|+/g, ' ')
      .replace(/\s+/g, ' ')
      // 清洗后若变成空串，回退原名，避免胶囊标题空白。
      .trim() || name
  )
}

/**
 * 从当前账本的账单里抽出指定行程的笔数和分币种合计。
 * 没有行程名时返回 null，记一笔页就不渲染概览条。
 * 日常账本 totals 只含支出；另附 dailyBalance。
 */
export function buildTripOverview(
  expenses: Expense[],
  tripName: string | null,
  spaceType: SpaceType = 'travel',
): TripOverview | null {
  const trip = tripName?.trim()
  // 空白行程名视为未选择，调用方得到 null 而不是一张 0 笔的空卡片。
  if (!trip) return null
  const isDaily = spaceType === 'daily'
  // 日常：调用方已按账本/时间范围筛好，不再按 tripName 切（兼容旧月度行程名）
  const list = isDaily
    ? expenses
    : expenses.filter((expense) => expense.tripName.trim() === trip)

  const expenseByCurrency = new Map<string, number>()
  const incomeByCurrency = new Map<string, number>()
  for (const expense of list) {
    const map =
      isDaily && expense.transactionType === 'income'
        ? incomeByCurrency
        : expenseByCurrency
    map.set(expense.currency, (map.get(expense.currency) ?? 0) + expense.amount)
  }

  const totals = [...expenseByCurrency.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => {
      // 人民币固定排在其它币种前面，其余按金额从高到低，国内出行先看本位币。
      if (a.currency === 'CNY') return -1
      if (b.currency === 'CNY') return 1
      return b.amount - a.amount
    })

  let dailyBalance: TripOverview['dailyBalance']
  if (isDaily) {
    const currency =
      totals[0]?.currency ||
      [...incomeByCurrency.keys()].sort((a, b) => {
        if (a === 'CNY') return -1
        if (b === 'CNY') return 1
        return a.localeCompare(b)
      })[0] ||
      'CNY'
    const income = incomeByCurrency.get(currency) ?? 0
    const expense = expenseByCurrency.get(currency) ?? 0
    dailyBalance = {
      currency,
      income,
      expense,
      balance: income - expense,
    }
  }

  return {
    name: tripDisplayName(trip),
    count: list.length,
    totals,
    dailyBalance,
  }
}
