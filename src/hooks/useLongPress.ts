/**
 * @file 长按手势钩子
 * @description
 * 用于账本卡片进多选、行程封面菜单等场景。
 * 默认「按住达标后在抬起时触发」，避免菜单刚出现就被同一次松手指点中。
 * 按住期间若位移超过阈值，取消长按，避免滑动列表误开弹窗。
 * 模块级 suppressClicksUntil：长按后一段时间内吞掉 click，防误进明细/切换账本。
 */
import { useCallback, useRef } from 'react'
import type { MouseEvent, PointerEvent } from 'react'

/** 判定为长按所需按住时长（毫秒） */
const HOLD_MS = 600
/** 长按触发后抑制 click 的窗口（毫秒），覆盖抬起后的合成 click */
const CLICK_SUPPRESS_MS = 900
/** 按住期间位移超过该像素则视为滚动/拖动，取消长按 */
const MOVE_CANCEL_PX = 10

/** 全局截止时间戳：多实例共享，避免一张卡武装后另一张仍收到 click */
let suppressClicksUntil = 0

/**
 * @description 清掉长按带来的全局 click 抑制（下拉刷新结束等手势被系统取消后调用）
 */
export function clearLongPressClickSuppress() {
  suppressClicksUntil = 0
}

type LongPressHandlers = {
  onPointerDown: (event: PointerEvent) => void
  onPointerMove: (event: PointerEvent) => void
  onPointerUp: (event: PointerEvent) => void
  onPointerLeave: (event: PointerEvent) => void
  onPointerCancel: (event: PointerEvent) => void
  /** 在 onClick 开头调用：若应吞掉则返回 true */
  suppressClickAfterLongPress: (event?: MouseEvent) => boolean
}

type UseLongPressOptions = {
  /**
   * true（默认）：达标后在 pointer up 再回调，适合弹出菜单。
   * false：达标瞬间回调（如账本进多选），抬起后的 click 仍需 suppress。
   */
  fireOnRelease?: boolean
}

/**
 * @description 绑定长按：返回 pointer 事件处理器与 click 抑制函数
 * @param onLongPress 长按成功回调
 * @param enabled false 时完全不响应（如已在多选态）
 * @param options.fireOnRelease 见类型说明
 * @returns LongPressHandlers
 */
export function useLongPress(
  onLongPress: () => void,
  enabled = true,
  options: UseLongPressOptions = {},
): LongPressHandlers {
  const fireOnRelease = options.fireOnRelease !== false
  const timerRef = useRef<number | null>(null)
  const armedRef = useRef(false)
  const isLongPressed = useRef(false)
  const startPosRef = useRef<{ x: number; y: number } | null>(null)
  /** 本轮按住已因位移取消，抬起时不得再触发长按 */
  const cancelledByMoveRef = useRef(false)

  const clearTimer = useCallback(() => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const armClickSuppress = useCallback(() => {
    isLongPressed.current = true
    suppressClicksUntil = Date.now() + CLICK_SUPPRESS_MS
  }, [])

  const cancelDueToMove = useCallback(() => {
    cancelledByMoveRef.current = true
    clearTimer()
    armedRef.current = false
  }, [clearTimer])

  const onPointerDown = useCallback(
    (event: PointerEvent) => {
      // 只响应主指针（左手指/左键），忽略右键
      if (!enabled || event.button !== 0) return
      armedRef.current = false
      isLongPressed.current = false
      cancelledByMoveRef.current = false
      startPosRef.current = { x: event.clientX, y: event.clientY }
      clearTimer()
      timerRef.current = window.setTimeout(() => {
        // 定时器触发前若已滑动，不再武装
        if (cancelledByMoveRef.current) return
        armedRef.current = true
        armClickSuppress()
        if (!fireOnRelease) {
          onLongPress()
        }
      }, HOLD_MS)
    },
    [armClickSuppress, clearTimer, enabled, fireOnRelease, onLongPress],
  )

  const onPointerMove = useCallback(
    (event: PointerEvent) => {
      if (!enabled || !startPosRef.current || cancelledByMoveRef.current) return
      const dx = Math.abs(event.clientX - startPosRef.current.x)
      const dy = Math.abs(event.clientY - startPosRef.current.y)
      if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) {
        cancelDueToMove()
      }
    },
    [cancelDueToMove, enabled],
  )

  const finish = useCallback(
    (event?: PointerEvent) => {
      clearTimer()
      startPosRef.current = null
      if (cancelledByMoveRef.current) {
        cancelledByMoveRef.current = false
        armedRef.current = false
        return
      }
      if (armedRef.current && fireOnRelease) {
        armedRef.current = false
        armClickSuppress()
        event?.preventDefault()
        onLongPress()
        return
      }
      armedRef.current = false
      // 已触发过长按：阻止后续默认行为带来的多余点击
      if (isLongPressed.current || Date.now() < suppressClicksUntil) {
        event?.preventDefault()
      }
    },
    [armClickSuppress, clearTimer, fireOnRelease, onLongPress],
  )

  const onPointerUp = useCallback(
    (event: PointerEvent) => {
      finish(event)
    },
    [finish],
  )

  const onPointerLeave = useCallback(
    (event: PointerEvent) => {
      // 手指滑出卡片：取消计时与「抬起才触发」的已武装长按，避免在卡片外松手误开菜单
      clearTimer()
      startPosRef.current = null
      cancelledByMoveRef.current = false
      if (armedRef.current && fireOnRelease) {
        armedRef.current = false
        return
      }
      if (isLongPressed.current || Date.now() < suppressClicksUntil) {
        event.preventDefault()
      }
    },
    [clearTimer, fireOnRelease],
  )

  const onPointerCancel = useCallback(() => {
    // 下拉刷新等会 cancel 指针：必须清抑制，否则松手后第一下「…」会被吞掉
    clearTimer()
    startPosRef.current = null
    cancelledByMoveRef.current = false
    armedRef.current = false
    isLongPressed.current = false
    suppressClicksUntil = 0
  }, [clearTimer])

  const suppressClickAfterLongPress = useCallback((event?: MouseEvent) => {
    const blocked = isLongPressed.current || Date.now() < suppressClicksUntil
    if (!blocked) return false
    isLongPressed.current = false
    event?.preventDefault()
    event?.stopPropagation()
    return true
  }, [])

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerLeave,
    onPointerCancel,
    suppressClickAfterLongPress,
  }
}
