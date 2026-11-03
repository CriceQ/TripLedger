import { useCallback, useRef } from 'react'
import type { MouseEvent, PointerEvent } from 'react'

const HOLD_MS = 600
const CLICK_SUPPRESS_MS = 900

let suppressClicksUntil = 0

type LongPressHandlers = {
  onPointerDown: (event: PointerEvent) => void
  onPointerUp: (event: PointerEvent) => void
  onPointerLeave: (event: PointerEvent) => void
  onPointerCancel: (event: PointerEvent) => void
  suppressClickAfterLongPress: (event?: MouseEvent) => boolean
}

type UseLongPressOptions = {
  /**
   * When true (default), onLongPress runs on finger-up after a successful hold.
   * Avoids the release click landing on a menu that appeared under the finger.
   */
  fireOnRelease?: boolean
}

/**
 * Long-press helper.
 * Default: arm after HOLD_MS, fire callback on pointer up (safe for menus).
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
      // Leaving the card cancels an armed-but-not-fired long press.
      clearTimer()
      if (armedRef.current && fireOnRelease) {
        // Treat leave-after-arm as cancel (finger slid off).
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
