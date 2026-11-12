/**
 * @file DatePicker 月历横滑切月
 * @description 触控判定逻辑原样迁自 DatePicker，主组件只绑定 handler。
 */
import { useRef } from 'react'
import type { TouchEvent as ReactTouchEvent } from 'react'
import { SWIPE_AXIS_RATIO, SWIPE_MIN_DX } from '@/components/ui/datePickerModel'

/** @description 返回网格触控四件套；横滑成功时调用 onSwipeMonth(+1/-1) */
export function useDatePickerSwipe(onSwipeMonth: (delta: number) => void) {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  /** 本次触摸已判定为切月滑动，吞掉随后的日期点击 */
  const swipeConsumedRef = useRef(false)

  function onTouchStart(event: ReactTouchEvent) {
    const touch = event.touches[0]
    if (!touch) return
    touchStartRef.current = { x: touch.clientX, y: touch.clientY }
    swipeConsumedRef.current = false
  }

  function onTouchMove(event: ReactTouchEvent) {
    const start = touchStartRef.current
    const touch = event.touches[0]
    if (!start || !touch) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (
      Math.abs(dx) >= SWIPE_MIN_DX &&
      Math.abs(dx) >= Math.abs(dy) * SWIPE_AXIS_RATIO
    ) {
      if (event.cancelable) event.preventDefault()
    }
  }

  function onTouchEnd(event: ReactTouchEvent) {
    const start = touchStartRef.current
    touchStartRef.current = null
    const touch = event.changedTouches[0]
    if (!start || !touch) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) < SWIPE_MIN_DX) return
    if (Math.abs(dx) < Math.abs(dy) * SWIPE_AXIS_RATIO) return
    swipeConsumedRef.current = true
    onSwipeMonth(dx < 0 ? 1 : -1)
  }

  function onTouchCancel() {
    touchStartRef.current = null
  }

  function consumeSwipeIfNeeded() {
    if (!swipeConsumedRef.current) return false
    swipeConsumedRef.current = false
    return true
  }

  return {
    touchHandlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel },
    consumeSwipeIfNeeded,
  }
}
