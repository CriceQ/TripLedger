/**
 * @file 日常流水 · 底部「加载更多」触发器
 * @description 不自动请求：需点击文案，或在底栏区域继续上拉超过阈值。
 */
import { useRef, type TouchEvent } from 'react'
import { DailyFlowLoadingDots } from '@/components/business/daily/DailyFlowToolbar'

/** 底栏上拉触发阈值（px）：继续往上拖这么多才加载 */
const PULL_UP_THRESHOLD_PX = 48

type Props = {
  hasMore: boolean
  isLoadingMore: boolean
  /** 首屏全量 loading 时不展示底栏文案 */
  isInitialLoading: boolean
  hasItems: boolean
  onLoadMore: () => void
}

/** @description 列表底部：上滑/点击加载；加载中；没有更多 */
export default function DailyFlowLoadMoreFooter({
  hasMore,
  isLoadingMore,
  isInitialLoading,
  hasItems,
  onLoadMore,
}: Props) {
  const touchStartY = useRef<number | null>(null)
  const triggeredRef = useRef(false)

  if (!hasItems && !isLoadingMore) return null

  function handleTouchStart(event: TouchEvent) {
    touchStartY.current = event.touches[0]?.clientY ?? null
    triggeredRef.current = false
  }

  function handleTouchMove(event: TouchEvent) {
    if (isLoadingMore || !hasMore || triggeredRef.current) return
    const startY = touchStartY.current
    const currentY = event.touches[0]?.clientY
    if (startY == null || currentY == null) return
    // 手指上移 → clientY 变小 → 正差值为上拉距离
    const pullUp = startY - currentY
    if (pullUp >= PULL_UP_THRESHOLD_PX) {
      triggeredRef.current = true
      onLoadMore()
    }
  }

  function handleTouchEnd() {
    touchStartY.current = null
  }

  return (
    <div
      className="flex min-h-12 w-full flex-col items-center justify-center py-4 select-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {isLoadingMore || isInitialLoading ? (
        <div className="flex flex-col items-center gap-2">
          <DailyFlowLoadingDots />
          <p className="text-center text-[11px] font-light text-stone-300">
            正在加载...
          </p>
        </div>
      ) : hasMore ? (
        <button
          type="button"
          className="min-h-10 px-4 text-center text-[11px] font-light tracking-wide text-stone-300 transition-opacity active:opacity-60"
          onClick={() => onLoadMore()}
        >
          ↓ 上滑加载更多
        </button>
      ) : (
        <p className="text-center text-[11px] font-light text-stone-300">
          没有更多记录了
        </p>
      )}
    </div>
  )
}
