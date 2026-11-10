/**
 * @file 日常流水 · 跨月瀑布分页 Hook
 * @description 锚点月第 1 页起；触底走 loadNextFlowChunk（当月→上月）。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { isRequestAborted } from '@/api/pocketbase'
import type { Expense, TransactionType } from '@/types'
import { prevMonthKey, type MonthKey } from '@/utils/dailyFlow'
import {
  fetchFlowMonthPage,
  loadNextFlowChunk,
  type FlowTailState,
} from '@/utils/dailyFlowLoadMore'
import { mergeExpensesById } from '@/utils/dailyFlowPagination'
import { sortExpenses } from '@/utils/tripOverview'

export type DailyFlowTxFilter = '' | TransactionType

export type UseDailyFlowExpensesArgs = {
  spaceId: string | null
  monthKey: MonthKey
  txFilter?: DailyFlowTxFilter
  category?: string
  onMergeExpenses?: (rows: Expense[]) => void
}

export type UseDailyFlowExpensesResult = {
  items: Expense[]
  tailMonthKey: MonthKey
  isLoading: boolean
  isLoadingMore: boolean
  hasMore: boolean
  error: string
  loadMore: () => void
  refresh: () => Promise<void>
  removeLocal: (id: string) => void
  patchLocal: (row: Expense) => void
}

/** @description 跨月无限滚动数据源（perPage=30） */
export function useDailyFlowExpenses({
  spaceId,
  monthKey,
  txFilter = '',
  category = '',
  onMergeExpenses,
}: UseDailyFlowExpensesArgs): UseDailyFlowExpensesResult {
  const [items, setItems] = useState<Expense[]>([])
  const [tail, setTail] = useState<FlowTailState>(() => ({
    monthKey,
    page: 0,
    totalPages: 0,
  }))
  const [hasMore, setHasMore] = useState(true)
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState('')

  const loadingRef = useRef(false)
  const requestSeqRef = useRef(0)
  const itemsLenRef = useRef(0)
  const tailRef = useRef(tail)
  const onMergeRef = useRef(onMergeExpenses)
  onMergeRef.current = onMergeExpenses
  itemsLenRef.current = items.length
  tailRef.current = tail

  const filtersKey = `${txFilter}|${category.trim()}`

  const runInitial = useCallback(
    async (anchor: MonthKey, mode: 'replace' | 'silent') => {
      const id = String(spaceId ?? '').trim()
      if (!id) {
        setItems([])
        setTail({ monthKey: anchor, page: 0, totalPages: 0 })
        setHasMore(false)
        return
      }
      if (loadingRef.current) return
      loadingRef.current = true
      const seq = ++requestSeqRef.current
      if (mode === 'replace') {
        setItems([])
        setHasMore(true)
      }
      if (itemsLenRef.current === 0) setIsLoading(true)
      setError('')
      try {
        const result = await fetchFlowMonthPage(id, anchor, 1, {
          txFilter,
          category,
          requestKey: `daily-flow:init:${id}:${anchor}:${filtersKey}`,
        })
        if (seq !== requestSeqRef.current) return
        setItems(sortExpenses(result.items))
        setTail({
          monthKey: anchor,
          page: result.page,
          totalPages: Math.max(
            result.totalPages,
            result.items.length > 0 ? 1 : 0,
          ),
        })
        setHasMore(
          result.page < result.totalPages || Boolean(prevMonthKey(anchor)),
        )
        if (result.items.length > 0) onMergeRef.current?.(result.items)
      } catch (err) {
        if (seq !== requestSeqRef.current) return
        if (isRequestAborted(err)) return
        setError(err instanceof Error ? err.message : '加载流水失败')
        if (mode === 'replace') {
          setItems([])
          setTail({ monthKey: anchor, page: 0, totalPages: 0 })
          setHasMore(false)
        }
      } finally {
        if (seq === requestSeqRef.current) {
          loadingRef.current = false
          setIsLoading(false)
          setIsLoadingMore(false)
        }
      }
    },
    [spaceId, txFilter, category, filtersKey],
  )

  useEffect(() => {
    loadingRef.current = false
    void runInitial(monthKey, 'replace')
  }, [monthKey, filtersKey, runInitial])

  const loadMore = useCallback(() => {
    if (loadingRef.current || isLoading || isLoadingMore || !hasMore) return
    const id = String(spaceId ?? '').trim()
    if (!id) return

    void (async () => {
      loadingRef.current = true
      const seq = ++requestSeqRef.current
      setIsLoadingMore(true)
      setError('')
      try {
        const result = await loadNextFlowChunk({
          spaceId: id,
          cursor: tailRef.current,
          txFilter,
          category,
          filtersKey,
        })
        if (seq !== requestSeqRef.current) return
        if (result.kind === 'exhausted') {
          setHasMore(false)
          return
        }
        setItems((prev) =>
          sortExpenses(mergeExpensesById(prev, result.items)),
        )
        setTail(result.tail)
        setHasMore(result.hasMore)
        if (result.items.length > 0) onMergeRef.current?.(result.items)
      } catch (err) {
        if (seq !== requestSeqRef.current) return
        if (isRequestAborted(err)) return
        setError(err instanceof Error ? err.message : '加载更多失败')
      } finally {
        if (seq === requestSeqRef.current) {
          loadingRef.current = false
          setIsLoadingMore(false)
        }
      }
    })()
  }, [
    spaceId,
    hasMore,
    isLoading,
    isLoadingMore,
    txFilter,
    category,
    filtersKey,
  ])

  const refresh = useCallback(async () => {
    loadingRef.current = false
    await runInitial(monthKey, 'silent')
  }, [runInitial, monthKey])

  const removeLocal = useCallback((id: string) => {
    const target = id.trim()
    if (!target) return
    setItems((prev) => prev.filter((row) => row.id !== target))
  }, [])

  const patchLocal = useCallback((row: Expense) => {
    setItems((prev) => {
      if (!prev.some((item) => item.id === row.id)) return prev
      return sortExpenses(
        prev.map((item) => (item.id === row.id ? row : item)),
      )
    })
  }, [])

  return {
    items,
    tailMonthKey: tail.monthKey,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    loadMore,
    refresh,
    removeLocal,
    patchLocal,
  }
}
