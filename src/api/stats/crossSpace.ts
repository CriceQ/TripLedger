/**
 * @file 跨账本统计 · 服务端聚合 API 客户端
 * @description 调用 pb_hooks `GET /api/stats/cross-space`；返回按币种原金额，前端再折算。
 */
import { pb } from '@/api/pocketbase'

/** 单账本按币种合计 */
export type CurrencyAmountMap = Record<string, number>

export type CrossSpaceMonthlyBucket = {
  /** YYYY-MM */
  month: string
  byCurrency: CurrencyAmountMap
}

export type CrossSpaceServerSpaceRow = {
  spaceId: string
  expenseByCurrency: CurrencyAmountMap
  incomeByCurrency: CurrencyAmountMap
  monthlyExpense: CrossSpaceMonthlyBucket[]
}

export type CrossSpaceServerPayload = {
  startDate: string
  endDate: string
  spaces: CrossSpaceServerSpaceRow[]
}

export type FetchCrossSpaceStatsArgs = {
  spaceIds: string[]
  startDate?: string
  endDate?: string
}

/**
 * @description 请求服务端跨账本聚合（需已登录；JWT 由 SDK 自动带上）
 */
export async function fetchCrossSpaceStats(
  args: FetchCrossSpaceStatsArgs,
): Promise<CrossSpaceServerPayload> {
  const ids = [...new Set(args.spaceIds.map((id) => id.trim()).filter(Boolean))]
  if (ids.length === 0) {
    return { startDate: '', endDate: '', spaces: [] }
  }

  const query: Record<string, string> = {
    spaceIds: ids.join(','),
  }
  const start = String(args.startDate ?? '').trim()
  const end = String(args.endDate ?? '').trim()
  if (start) query.startDate = start
  if (end) query.endDate = end

  return pb.send<CrossSpaceServerPayload>('/api/stats/cross-space', {
    method: 'GET',
    query,
  })
}
