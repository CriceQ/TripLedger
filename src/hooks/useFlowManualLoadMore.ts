/**
 * @file 流水加载更多 + 滚动位置钉住
 * @description
 * 触底 / 点击触发加载；实际滚动在 `.ledger-ptr .ptr__children`，钉住时写到该节点。
 */
import { useEffect, useRef } from 'react'

type Args = {
  isLoading: boolean
  isLoadingMore: boolean
  hasMore: boolean
  itemsLength: number
  loadMore: () => void
}

/** @description 定位 PTR 内部真正的 overflow 滚动节点 */
function findFlowScroller(from: HTMLElement | null): HTMLElement | null {
  const root =
    (from?.closest('.ledger-ptr') as HTMLElement | null) ??
    (document.querySelector('.ledger-ptr') as HTMLElement | null)
  if (!root) return null
  const children = root.querySelector('.ptr__children') as HTMLElement | null
  return children ?? root
}

/**
 * @description 点击/上拉触发加载；追加完成后把列表滚动钉回加载前位置。
 */
export function useFlowManualLoadMore({
  isLoading,
  isLoadingMore,
  hasMore,
  itemsLength,
  loadMore,
}: Args) {
  const anchorNodeRef = useRef<HTMLElement | null>(null)
  const pendingScrollTopRef = useRef<number | null>(null)

  function bindRoot(node: HTMLDivElement | null) {
    anchorNodeRef.current = node
  }

  function handleLoadMore() {
    if (isLoadingMore || isLoading || !hasMore) return
    const scroller = findFlowScroller(anchorNodeRef.current)
    pendingScrollTopRef.current = scroller?.scrollTop ?? window.scrollY
    loadMore()
  }

  useEffect(() => {
    if (isLoadingMore) return
    const top = pendingScrollTopRef.current
    if (top == null) return
    pendingScrollTopRef.current = null
    const scroller = findFlowScroller(anchorNodeRef.current)
    requestAnimationFrame(() => {
      if (scroller) scroller.scrollTop = top
      else window.scrollTo({ top })
    })
  }, [isLoadingMore, itemsLength])

  return { bindRoot, handleLoadMore }
}
