/**
 * @file 日常统计 · 服务端聚合 + 短区间明细
 * @description
 * 图表一律走 `/api/stats/daily-summary`；
 * 仅当跨度 ≤31 天时额外拉区间明细，供排行/点选编辑（日历按日数据已在 summary.daily）。
 * 若 summary 未带笔数（旧 hooks / COUNT 失败），用 getList.totalItems 补齐。
 */
import { useEffect, useRef, useState } from 'react'
import {
  countExpensesInRange,
  fetchExpensesInRange,
} from '@/api/expenses'
import {
  fetchDailySummary,
  type DailySummaryPayload,
} from '@/api/stats/dailySummary'
import { isRequestAborted } from '@/api/pocketbase'
import type { Expense } from '@/types'
import { allowsDayCharts, type DateRange } from '@/utils/dailyLedger'
import { sortExpenses } from '@/utils/tripOverview'

type Args = {
  spaceId: string | null
  dateRange: DateRange
  /** 短区间明细合并进全局 store，供点排行进编辑 */
  onMergeExpenses?: (rows: Expense[]) => void
}

/**
 * @description 区间变化时拉 summary；短区间再拉明细；必要时补笔数。
 */
export function useDailyStatsExpenses({
  spaceId,
  dateRange,
  onMergeExpenses,
}: Args) {
  const [summary, setSummary] = useState<DailySummaryPayload | null>(null)
  const [items, setItems] = useState<Expense[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const seqRef = useRef(0)
  const onMergeRef = useRef(onMergeExpenses)
  onMergeRef.current = onMergeExpenses

  useEffect(() => {
    const id = String(spaceId ?? '').trim()
    if (!id || !dateRange.start || !dateRange.end) {
      setSummary(null)
      setItems([])
      return
    }
    const seq = ++seqRef.current
    let cancelled = false
    setIsLoading(true)
    setError('')
    const needDetails = allowsDayCharts(dateRange)

    void (async () => {
      try {
        const [nextSummary, detailList] = await Promise.all([
          fetchDailySummary({
            spaceId: id,
            startDate: dateRange.start,
            endDate: dateRange.end,
          }),
          needDetails
            ? fetchExpensesInRange(id, {
                dateStart: dateRange.start,
                dateEnd: dateRange.end,
                requestKey: `daily-stats-detail:${id}:${dateRange.start}:${dateRange.end}`,
              })
            : Promise.resolve([] as Expense[]),
        ])
        if (cancelled || seq !== seqRef.current) return

        // hooks COUNT 若仍为 0，用 PB totalItems 兜底，保证「共 X 笔」可读
        let patched = nextSummary
        const hasServerCount =
          (Number(nextSummary.totalCount) || 0) > 0 ||
          (Number(nextSummary.expenseCount) || 0) > 0 ||
          (Number(nextSummary.incomeCount) || 0) > 0
        if (!hasServerCount) {
          // 全部 = 不限类型；收入单独计；支出 = 全部 − 收入（含旧数据空 transactionType）
          const [totalCount, incomeCount] = await Promise.all([
            countExpensesInRange(id, {
              dateStart: dateRange.start,
              dateEnd: dateRange.end,
              requestKey: `daily-stats-count-all:${id}:${dateRange.start}:${dateRange.end}`,
            }),
            countExpensesInRange(id, {
              dateStart: dateRange.start,
              dateEnd: dateRange.end,
              transactionType: 'income',
              requestKey: `daily-stats-count-inc:${id}:${dateRange.start}:${dateRange.end}`,
            }),
          ])
          if (cancelled || seq !== seqRef.current) return
          const expenseCount = Math.max(0, totalCount - incomeCount)
          patched = {
            ...nextSummary,
            expenseCount,
            incomeCount,
            totalCount,
          }
        }

        setSummary(patched)
        const sorted = sortExpenses(detailList)
        setItems(sorted)
        if (sorted.length > 0) onMergeRef.current?.(sorted)
      } catch (err) {
        if (cancelled || seq !== seqRef.current) return
        if (isRequestAborted(err)) return
        setError(err instanceof Error ? err.message : '加载统计失败')
        setSummary(null)
        setItems([])
      } finally {
        if (!cancelled && seq === seqRef.current) setIsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [spaceId, dateRange.start, dateRange.end])

  return { summary, items, isLoading, error }
}
