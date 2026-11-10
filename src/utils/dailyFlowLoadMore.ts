/**
 * @file 日常流水 · 触底加载一步
 * @description 当月下一页，或跳到上一有数据月的第 1 页。
 */
import {
  EXPENSE_PAGE_SIZE,
  fetchExpensesPage,
  type ExpensesPageResult,
} from '@/api/expenses'
import type { Expense, TransactionType } from '@/types'
import {
  parseMonthKey,
  prevMonthKey,
  type MonthKey,
} from '@/utils/dailyFlow'
import {
  MAX_EMPTY_MONTH_SKIPS,
  monthKeyAllowed,
} from '@/utils/dailyFlowPagination'
import { rangeForYearMonth } from '@/utils/dailyLedger'

export type FlowTailState = {
  monthKey: MonthKey
  page: number
  totalPages: number
}

export type FlowLoadMoreInput = {
  spaceId: string
  cursor: FlowTailState
  txFilter: '' | TransactionType
  category: string
  filtersKey: string
}

export type FlowLoadMoreResult =
  | { kind: 'chunk'; items: Expense[]; tail: FlowTailState; hasMore: boolean }
  | { kind: 'exhausted' }

/** @description 拉取指定月的一页 */
export async function fetchFlowMonthPage(
  spaceId: string,
  targetMonth: MonthKey,
  page: number,
  opts: {
    txFilter: '' | TransactionType
    category: string
    requestKey: string | null
  },
): Promise<ExpensesPageResult> {
  const parsed = parseMonthKey(targetMonth)
  if (!parsed) {
    return {
      items: [],
      page: 1,
      perPage: EXPENSE_PAGE_SIZE,
      totalItems: 0,
      totalPages: 0,
    }
  }
  const range = rangeForYearMonth(parsed.year, parsed.month)
  const categoryTrim = opts.category.trim()
  return fetchExpensesPage(spaceId, {
    page,
    perPage: EXPENSE_PAGE_SIZE,
    dateStart: range.start,
    dateEnd: range.end,
    transactionType: opts.txFilter === '' ? undefined : opts.txFilter,
    category: categoryTrim || undefined,
    requestKey: opts.requestKey,
  })
}

/**
 * @description 执行一次「加载更多」：优先当月下一页，否则探上月。
 */
export async function loadNextFlowChunk(
  input: FlowLoadMoreInput,
): Promise<FlowLoadMoreResult> {
  const { spaceId, cursor, txFilter, category, filtersKey } = input
  const common = { txFilter, category }

  if (cursor.page > 0 && cursor.page < cursor.totalPages) {
    const nextPage = cursor.page + 1
    const result = await fetchFlowMonthPage(spaceId, cursor.monthKey, nextPage, {
      ...common,
      requestKey: `daily-flow:${spaceId}:${cursor.monthKey}:${filtersKey}:p${nextPage}`,
    })
    const tail: FlowTailState = {
      monthKey: cursor.monthKey,
      page: result.page,
      totalPages: result.totalPages,
    }
    return {
      kind: 'chunk',
      items: result.items,
      tail,
      hasMore:
        result.page < result.totalPages ||
        Boolean(prevMonthKey(cursor.monthKey)),
    }
  }

  let probe: MonthKey | null = prevMonthKey(cursor.monthKey)
  let emptySkips = 0
  while (probe && emptySkips < MAX_EMPTY_MONTH_SKIPS) {
    if (!monthKeyAllowed(probe)) break
    const result = await fetchFlowMonthPage(spaceId, probe, 1, {
      ...common,
      requestKey: `daily-flow:${spaceId}:${probe}:${filtersKey}:p1`,
    })
    if (result.totalItems === 0 || result.items.length === 0) {
      emptySkips += 1
      probe = prevMonthKey(probe)
      continue
    }
    const tail: FlowTailState = {
      monthKey: probe,
      page: result.page,
      totalPages: result.totalPages,
    }
    return {
      kind: 'chunk',
      items: result.items,
      tail,
      hasMore:
        result.page < result.totalPages || Boolean(prevMonthKey(probe)),
    }
  }
  return { kind: 'exhausted' }
}
