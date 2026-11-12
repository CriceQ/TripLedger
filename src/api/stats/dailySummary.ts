/**
 * @file 日常统计 · 服务端聚合 API 客户端
 * @description 调用 pb_hooks `GET /api/stats/daily-summary`；原币种返回，前端折汇。
 */
import { pb } from '@/api/pocketbase'
import type { CurrencyAmountMap } from '@/api/stats/crossSpace'

export type DailySummaryMonthlyBucket = {
  month: string
  expenseByCurrency: CurrencyAmountMap
  incomeByCurrency: CurrencyAmountMap
}

export type DailySummaryDayBucket = {
  date: string
  expenseByCurrency: CurrencyAmountMap
  incomeByCurrency: CurrencyAmountMap
}

export type DailySummaryPayload = {
  spaceId: string
  startDate: string
  endDate: string
  daySpan: number
  /** 区间支出笔数（服务端 COUNT） */
  expenseCount?: number
  /** 区间收入笔数 */
  incomeCount?: number
  /** 支出 + 收入 */
  totalCount?: number
  expenseByCurrency: CurrencyAmountMap
  incomeByCurrency: CurrencyAmountMap
  /** 分类 → 币种 → 金额 */
  expenseByCategory: Record<string, CurrencyAmountMap>
  incomeByCategory: Record<string, CurrencyAmountMap>
  monthly: DailySummaryMonthlyBucket[]
  /** 仅当 daySpan ≤ 31 时出现 */
  daily?: DailySummaryDayBucket[]
}

export type FetchDailySummaryArgs = {
  spaceId: string
  startDate: string
  endDate: string
}

/** @description 请求日常统计聚合（需登录） */
export async function fetchDailySummary(
  args: FetchDailySummaryArgs,
): Promise<DailySummaryPayload> {
  const spaceId = args.spaceId.trim()
  const startDate = args.startDate.trim()
  const endDate = args.endDate.trim()
  if (!spaceId || !startDate || !endDate) {
    return {
      spaceId,
      startDate,
      endDate,
      daySpan: 0,
      expenseByCurrency: {},
      incomeByCurrency: {},
      expenseByCategory: {},
      incomeByCategory: {},
      monthly: [],
    }
  }

  return pb.send<DailySummaryPayload>('/api/stats/daily-summary', {
    method: 'GET',
    query: { spaceId, startDate, endDate },
  })
}
