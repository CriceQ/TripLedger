/**
 * @file 日常统计 · 按时间区间拉取
 * @description 统计 Tab 只拉当前筛选闭区间，禁止 getFullList 无日期整本账本。
 */
import { useEffect, useRef, useState } from 'react'
import { fetchExpensesInRange } from '@/api/expenses'
import { isRequestAborted } from '@/api/pocketbase'
import type { Expense } from '@/types'
import type { DateRange } from '@/utils/dailyLedger'
import { sortExpenses } from '@/utils/tripOverview'

type Args = {
  spaceId: string | null
  dateRange: DateRange
  /** 合并进全局 store，供点排行进编辑 */
  onMergeExpenses?: (rows: Expense[]) => void
}

/**
 * @description 区间变化时重拉；返回该区间全部账单（供图表/排行）
 */
export function useDailyStatsExpenses({
  spaceId,
  dateRange,
  onMergeExpenses,
}: Args) {
  const [items, setItems] = useState<Expense[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const seqRef = useRef(0)
  const onMergeRef = useRef(onMergeExpenses)
  onMergeRef.current = onMergeExpenses

  useEffect(() => {
    const id = String(spaceId ?? '').trim()
    if (!id || !dateRange.start || !dateRange.end) {
      setItems([])
      return
    }
    const seq = ++seqRef.current
    let cancelled = false
    setIsLoading(true)
    setError('')
    void (async () => {
      try {
        const list = await fetchExpensesInRange(id, {
          dateStart: dateRange.start,
          dateEnd: dateRange.end,
          requestKey: `daily-stats:${id}:${dateRange.start}:${dateRange.end}`,
        })
        if (cancelled || seq !== seqRef.current) return
        const sorted = sortExpenses(list)
        setItems(sorted)
        if (sorted.length > 0) onMergeRef.current?.(sorted)
      } catch (err) {
        if (cancelled || seq !== seqRef.current) return
        if (isRequestAborted(err)) return
        setError(err instanceof Error ? err.message : '加载统计失败')
        setItems([])
      } finally {
        if (!cancelled && seq === seqRef.current) setIsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [spaceId, dateRange.start, dateRange.end])

  return { items, isLoading, error }
}
