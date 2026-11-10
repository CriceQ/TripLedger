/**
 * @file 日常账本 · 流水列表区
 * @description 按天分组 + 触底自动加载更多；筛选条由父级吸顶控制面板渲染。
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react'
import DailyFlowDayList from '@/components/business/daily/DailyFlowDayList'
import DailyFlowLoadMoreFooter from '@/components/business/daily/DailyFlowLoadMoreFooter'
import EmptyState from '@/components/ui/EmptyState'
import type { Expense } from '@/types'
import {
  useDailyFlowExpenses,
  type DailyFlowTxFilter,
} from '@/hooks/useDailyFlowExpenses'
import { useFlowManualLoadMore } from '@/hooks/useFlowManualLoadMore'
import { type MonthKey } from '@/utils/dailyFlow'
import { buildFlowDaySections } from '@/utils/dailyFlowDays'

type Props = {
  spaceId: string | null
  /** 锚点月（换月重置瀑布） */
  monthKey: MonthKey
  txFilter: DailyFlowTxFilter
  category: string
  onEdit: (id: string) => void
  onCopy?: (id: string) => void
  onDelete: (id: string) => void | Promise<void>
  /** 滚动可见月变化 → 顶栏月份文案 */
  onVisibleMonthChange?: (monthKey: MonthKey) => void
  onMergeExpenses?: (rows: Expense[]) => void
  onTotalChange?: (total: number) => void
  refreshRef?: MutableRefObject<(() => Promise<void>) | null>
}

/** @description 流水滚动列表：按天分组 + 底栏手动加载 */
export default function DailyFlowPanel({
  spaceId,
  monthKey,
  txFilter,
  category,
  onEdit,
  onCopy,
  onDelete,
  onVisibleMonthChange,
  onMergeExpenses,
  onTotalChange,
  refreshRef,
}: Props) {
  const [resetKey, setResetKey] = useState(0)
  const dayRefs = useRef<Map<string, HTMLElement>>(new Map())

  const {
    items,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    loadMore,
    refresh,
    removeLocal,
  } = useDailyFlowExpenses({
    spaceId,
    monthKey,
    txFilter,
    category,
    onMergeExpenses,
  })

  const { bindRoot, handleLoadMore } = useFlowManualLoadMore({
    isLoading,
    isLoadingMore,
    hasMore,
    itemsLength: items.length,
    loadMore,
  })

  const daySections = useMemo(() => buildFlowDaySections(items), [items])

  useEffect(() => {
    onTotalChange?.(items.length)
  }, [items.length, onTotalChange])

  // 锚点月 / 筛选变化时，可见月先对齐到锚点
  useEffect(() => {
    onVisibleMonthChange?.(monthKey)
  }, [monthKey, txFilter, category, onVisibleMonthChange])

  useEffect(() => {
    if (!refreshRef) return
    refreshRef.current = async () => {
      await refresh()
      setResetKey((n) => n + 1)
    }
    return () => {
      refreshRef.current = null
    }
  }, [refresh, refreshRef])

  // 日分区进入列表上半区 → 顶栏月份联动（不触发分页）
  useEffect(() => {
    if (daySections.length === 0) return
    const ptrRoot =
      (document.querySelector('.ledger-ptr') as HTMLElement | null) ?? null
    const scrollRoot =
      (ptrRoot?.querySelector('.ptr__children') as HTMLElement | null) ??
      ptrRoot
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        const top = visible[0]
        if (!top) return
        const key = (top.target as HTMLElement).dataset.monthKey
        if (key && /^\d{4}-\d{2}$/.test(key)) onVisibleMonthChange?.(key)
      },
      {
        root: scrollRoot,
        rootMargin: '-10% 0px -55% 0px',
        threshold: [0, 0.1, 0.4],
      },
    )
    for (const section of daySections) {
      const node = dayRefs.current.get(section.dayKey)
      if (node) observer.observe(node)
    }
    return () => observer.disconnect()
  }, [daySections, onVisibleMonthChange])

  const showEmpty = !isLoading && items.length === 0 && !error

  return (
    <div
      className="flex min-h-0 flex-1 flex-col pb-8 [overflow-anchor:none]"
      ref={bindRoot}
    >
      <div className="px-6 [overflow-anchor:auto]">
        {error ? (
          <p className="py-8 text-center text-sm font-light text-slate-400">
            {error}
          </p>
        ) : showEmpty ? (
          <EmptyState
            illustration="leaf"
            title="这里空空如也"
            hint="去记一笔，让流水慢慢生长"
          />
        ) : (
          <DailyFlowDayList
            sections={daySections}
            resetKey={resetKey}
            onEdit={onEdit}
            onCopy={onCopy}
            onDelete={async (id) => {
              await onDelete(id)
              // 服务端成功后再摘本地分页缓存，避免失败时列表空档
              removeLocal(id)
            }}
            bindDayRef={(dayKey, _monthKey, node) => {
              if (node) dayRefs.current.set(dayKey, node)
              else dayRefs.current.delete(dayKey)
            }}
          />
        )}

        <DailyFlowLoadMoreFooter
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          isInitialLoading={isLoading && items.length === 0}
          hasItems={items.length > 0}
          onLoadMore={handleLoadMore}
        />
      </div>
    </div>
  )
}
