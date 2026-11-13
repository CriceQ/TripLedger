/**
 * @file 日常支出排行 · 按金额分页
 * @description getList + sort=-amount,-date；每页 20 条，供完整排行详情无限加载。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchExpensesPage } from '@/api/expenses'
import { isRequestAborted } from '@/api/pocketbase'
import type { Expense } from '@/types'
import type { DateRange } from '@/utils/dailyLedger'

const RANK_PAGE_SIZE = 20

type Args = {
  spaceId: string | null
  dateRange: DateRange
  /** false 时不拉数（详情未打开） */
  enabled: boolean
  /** 与统计页细分类一致；空则不限 */
  category?: string
}

/**
 * @description 打开详情后按金额倒序分页；loadMore 追加下一页。
 */
export function useDailyExpenseRank({
  spaceId,
  dateRange,
  enabled,
  category = '',
}: Args) {
  const [items, setItems] = useState<Expense[]>([])
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const seqRef = useRef(0)

  const reload = useCallback(async () => {
    const id = String(spaceId ?? '').trim()
    if (!enabled || !id || !dateRange.start || !dateRange.end) {
      setItems([])
      setPage(0)
      setHasMore(false)
      return
    }
    const seq = ++seqRef.current
    setIsLoading(true)
    setError('')
    try {
      const result = await fetchExpensesPage(id, {
        page: 1,
        perPage: RANK_PAGE_SIZE,
        dateStart: dateRange.start,
        dateEnd: dateRange.end,
        transactionType: 'expense',
        category: category || undefined,
        sort: '-amount,-date',
        requestKey: `rank:${id}:${dateRange.start}:${dateRange.end}:${category}:1`,
      })
      if (seq !== seqRef.current) return
      setItems(result.items)
      setPage(1)
      setHasMore(result.page < result.totalPages)
    } catch (err) {
      if (seq !== seqRef.current) return
      if (isRequestAborted(err)) return
      setError(err instanceof Error ? err.message : '加载排行失败')
      setItems([])
      setHasMore(false)
    } finally {
      if (seq === seqRef.current) setIsLoading(false)
    }
  }, [spaceId, dateRange.start, dateRange.end, enabled, category])

  useEffect(() => {
    void reload()
  }, [reload])

  const loadMore = useCallback(async () => {
    const id = String(spaceId ?? '').trim()
    if (!enabled || !id || isLoading || isLoadingMore || !hasMore) return
    const nextPage = page + 1
    if (nextPage < 2) return
    setIsLoadingMore(true)
    setError('')
    try {
      const result = await fetchExpensesPage(id, {
        page: nextPage,
        perPage: RANK_PAGE_SIZE,
        dateStart: dateRange.start,
        dateEnd: dateRange.end,
        transactionType: 'expense',
        category: category || undefined,
        sort: '-amount,-date',
        requestKey: `rank:${id}:${dateRange.start}:${dateRange.end}:${category}:${nextPage}`,
      })
      setItems((prev) => {
        const seen = new Set(prev.map((row) => row.id))
        const merged = [...prev]
        for (const row of result.items) {
          if (!seen.has(row.id)) merged.push(row)
        }
        return merged
      })
      setPage(result.page)
      setHasMore(result.page < result.totalPages)
    } catch (err) {
      if (isRequestAborted(err)) return
      setError(err instanceof Error ? err.message : '加载更多失败')
    } finally {
      setIsLoadingMore(false)
    }
  }, [
    spaceId,
    dateRange.start,
    dateRange.end,
    category,
    enabled,
    isLoading,
    isLoadingMore,
    hasMore,
    page,
  ])

  return {
    items,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    loadMore,
    pageSize: RANK_PAGE_SIZE,
  }
}
