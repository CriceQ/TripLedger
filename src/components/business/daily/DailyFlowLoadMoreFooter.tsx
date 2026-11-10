/**
 * @file 日常流水 · 底部「加载更多」触发器
 * @description
 * IntersectionObserver 判定底栏完全进入滚动视口（rootMargin=0）；
 * 用户继续上滑触底时自动 fetchNextPage；无更多时取消监听。点击文案作兜底。
 */
import { useEffect, useRef } from 'react'
import { DailyFlowLoadingDots } from '@/components/business/daily/DailyFlowToolbar'

type Props = {
  hasMore: boolean
  isLoadingMore: boolean
  /** 首屏全量 loading 时不展示底栏文案 */
  isInitialLoading: boolean
  hasItems: boolean
  onLoadMore: () => void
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
 * @description 底栏是否相对滚动根「完全进入」视口（比单纯 ratio===1 更抗亚像素抖动）
 */
function isFullyInsideRoot(entry: IntersectionObserverEntry): boolean {
  if (!entry.isIntersecting) return false
  const root = entry.rootBounds
  if (!root) return entry.intersectionRatio >= 0.95
  const box = entry.boundingClientRect
  return (
    box.top >= root.top - 1 &&
    box.bottom <= root.bottom + 1 &&
    box.left >= root.left - 1 &&
    box.right <= root.right + 1
  )
}

/** @description 是否已滚到（或贴着）内容底部 */
function isScrollerAtBottom(scroller: HTMLElement, slackPx = 2): boolean {
  return scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - slackPx
}

/** @description 列表底部：触底自动加载 / 点击兜底；加载中；没有更多 */
export default function DailyFlowLoadMoreFooter({
  hasMore,
  isLoadingMore,
  isInitialLoading,
  hasItems,
  onLoadMore,
}: Props) {
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const onLoadMoreRef = useRef(onLoadMore)
  onLoadMoreRef.current = onLoadMore
  const loadingRef = useRef(isLoadingMore)
  loadingRef.current = isLoadingMore

  useEffect(() => {
    const node = sentinelRef.current
    if (!node) return
    // 没有更多 / 无数据：不观察，避免空转
    if (!hasMore || (!hasItems && !isLoadingMore)) return

    const scrollRoot = findFlowScroller(node)
    // 底栏已完全进入视口时置位；真正请求等继续上滑触底再发
    let footerFullyVisible = false

    const tryLoad = () => {
      if (loadingRef.current) return
      if (!footerFullyVisible) return
      if (scrollRoot && !isScrollerAtBottom(scrollRoot)) return
      onLoadMoreRef.current()
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        footerFullyVisible = isFullyInsideRoot(entry)
        // 短列表首屏已触底：完全可见即尝试加载
        if (footerFullyVisible) tryLoad()
      },
      {
        root: scrollRoot,
        rootMargin: '0px',
        threshold: [0, 0.25, 0.5, 0.75, 1],
      },
    )
    observer.observe(node)

    // 用户继续上滑：scrollTop 增大且贴底 → 触发
    const onScroll = () => {
      tryLoad()
    }
    scrollRoot?.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      observer.disconnect()
      scrollRoot?.removeEventListener('scroll', onScroll)
    }
  }, [hasMore, hasItems, isLoadingMore])

  if (!hasItems && !isLoadingMore) return null

  return (
    <div
      ref={sentinelRef}
      className="flex min-h-14 w-full flex-col items-center justify-center pb-10 pt-8 select-none"
    >
      {isLoadingMore || isInitialLoading ? (
        <div className="flex flex-col items-center gap-2">
          <DailyFlowLoadingDots />
          <p className="text-center text-[11px] font-light text-stone-300/90">
            正在加载中...
          </p>
        </div>
      ) : hasMore ? (
        <button
          type="button"
          className="min-h-10 px-4 text-center text-[11px] font-light tracking-wide text-stone-300/90 transition-opacity active:opacity-60"
          onClick={() => onLoadMore()}
        >
          ↓ 上滑加载更多
        </button>
      ) : (
        <p className="text-center text-[11px] font-light tracking-wide text-stone-300/80">
          没有更多记录了
        </p>
      )}
    </div>
  )
}
