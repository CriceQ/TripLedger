/**
 * @file 长按手势钩子
 * @description
 * 用于账本卡片进多选等场景。默认「按住达标后在抬起时触发」，避免菜单刚出现就被同一次松手指点中。
 * 模块级 suppressClicksUntil：长按后一段时间内吞掉 click，防误切换账本。
 */
import { useCallback, useRef } from 'react'
import type { MouseEvent, PointerEvent } from 'react'

/** 判定为长按所需按住时长（毫秒） */
const HOLD_MS = 600
/** 长按触发后抑制 click 的窗口（毫秒），覆盖抬起后的合成 click */
const CLICK_SUPPRESS_MS = 900

/** 全局截止时间戳：多实例共享，避免一张卡武装后另一张仍收到 click */
let suppressClicksUntil = 0

type LongPressHandlers = {
  onPointerDown: (event: PointerEvent) => void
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

  const onPointerDown = useCallback(
    (event: PointerEvent) => {
      // 只响应主指针（左手指/左键），忽略右键
      if (!enabled || event.button !== 0) return
      armedRef.current = false
      isLongPressed.current = false
      clearTimer()
      timerRef.current = window.setTimeout(() => {
        armedRef.current = true
        armClickSuppress()
        if (!fireOnRelease) {
          onLongPress()
        }
      }, HOLD_MS)
    },
    [armClickSuppress, clearTimer, enabled, fireOnRelease, onLongPress],
  )

  const finish = useCallback(
    (event?: PointerEvent) => {
      clearTimer()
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
      // 手指滑出卡片：取消「抬起才触发」的已武装长按，避免在卡片外松手误开菜单
      clearTimer()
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
    clearTimer()
    armedRef.current = false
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
    onPointerUp,
    onPointerLeave,
    onPointerCancel,
    suppressClickAfterLongPress,
  }
}
