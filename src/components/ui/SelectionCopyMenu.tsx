// size-exempt: 长按选区菜单定位与复制态一体，强相关不宜再拆
/**
 * @file 日系自定义「复制」气泡
 * @description
 * 放大镜/拖选时隐藏；松手后（或选区稳定后）再显示。
 * touchcancel = 系统接管选区，不是松手；松手常无 DOM 事件，改靠选区稳定检测。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { showToast } from '@/components/ui/Toast'

type MenuState = {
  text: string
  top: number
  left: number
}

function clampLeft(x: number): number {
  return Math.min(Math.max(x, 56), window.innerWidth - 56)
}

function readSelectionMenu(): MenuState | null {
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null
  }

  const text = selection.toString()
  if (!text) return null

  const range = selection.getRangeAt(0)
  let rect = range.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) {
    const rects = range.getClientRects()
    if (rects.length > 0) rect = rects[0]
  }

  if (rect.width === 0 && rect.height === 0) {
    const active = document.activeElement
    if (
      active instanceof HTMLInputElement ||
      active instanceof HTMLTextAreaElement
    ) {
      const box = active.getBoundingClientRect()
      return {
        text,
        top: Math.max(8, box.top - 48),
        left: clampLeft(box.left + box.width / 2),
      }
    }
    return {
      text,
      top: Math.max(12, window.innerHeight * 0.28),
      left: clampLeft(window.innerWidth / 2),
    }
  }

  const menuHeight = 40
  const gap = 10
  let top = rect.top - menuHeight - gap
  if (top < 8) {
    top = Math.min(rect.bottom + gap, window.innerHeight - menuHeight - 8)
  }

  return {
    text,
    top,
    left: clampLeft(rect.left + rect.width / 2),
  }
}

function readEditableSelectionMenu(): MenuState | null {
  const active = document.activeElement
  if (
    !(active instanceof HTMLInputElement) &&
    !(active instanceof HTMLTextAreaElement)
  ) {
    return null
  }
  const start = active.selectionStart
  const end = active.selectionEnd
  if (start == null || end == null || start === end) return null
  const text = active.value.slice(start, end)
  if (!text) return null
  const box = active.getBoundingClientRect()
  return {
    text,
    top: Math.max(8, box.top - 48),
    left: clampLeft(box.left + box.width / 2),
  }
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      ta.remove()
    }
  }
}

/**
 * @description 全局挂载：拖选藏气泡，松手/选区稳定后显示复制
 */
export function SelectionCopyMenu() {
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [visible, setVisible] = useState(false)
  const hideTimerRef = useRef<number | null>(null)
  const showTimerRef = useRef<number | null>(null)
  const pressingMenuRef = useRef(false)
  /** 仍有未取消的 DOM 触摸 */
  const fingerDownRef = useRef(false)
  /** 系统已接管选区（收到过 touchcancel），松手往往没有 touchend */
  const nativeSelectRef = useRef(false)
  const lastSelKeyRef = useRef('')

  const clearShowTimer = useCallback(() => {
    if (showTimerRef.current != null) {
      window.clearTimeout(showTimerRef.current)
      showTimerRef.current = null
    }
  }, [])

  const hideBubble = useCallback(() => {
    if (pressingMenuRef.current) return
    clearShowTimer()
    setVisible(false)
    if (hideTimerRef.current != null) window.clearTimeout(hideTimerRef.current)
    hideTimerRef.current = window.setTimeout(() => {
      setMenu(null)
      hideTimerRef.current = null
    }, 140)
  }, [clearShowTimer])

  const openBubble = useCallback((next: MenuState) => {
    if (hideTimerRef.current != null) {
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
    setMenu(next)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setVisible(true))
    })
  }, [])

  /**
   * 选区不再变化 delayMs 后弹出。
   * 拖选时 selectionchange 会不断清计时器，故放大镜期间不会弹出。
   */
  const armShowAfterQuiet = useCallback(
    (delayMs: number) => {
      clearShowTimer()
      showTimerRef.current = window.setTimeout(() => {
        showTimerRef.current = null
        if (pressingMenuRef.current) return
        // 仍有未结束的 DOM 手指：再等
        if (fingerDownRef.current) return

        const next = readSelectionMenu() ?? readEditableSelectionMenu()
        if (!next) {
          hideBubble()
          return
        }
        nativeSelectRef.current = false
        openBubble(next)
      }, delayMs)
    },
    [clearShowTimer, hideBubble, openBubble],
  )

  useEffect(() => {
    const onFingerDown = (event: Event) => {
      const target = event.target
      if (
        target instanceof Element &&
        target.closest('[data-selection-copy-menu]')
      ) {
        return
      }
      fingerDownRef.current = true
      nativeSelectRef.current = false
      hideBubble()
    }

    const onTouchCancel = () => {
      // 系统放大镜接管：触摸在 DOM 侧结束，但手指可能还在拖选
      fingerDownRef.current = false
      nativeSelectRef.current = true
      hideBubble()
      // 不立刻弹；等选区安静（松手后 selection 不再变）
      armShowAfterQuiet(450)
    }

    const onFingerUp = () => {
      fingerDownRef.current = false
      // 真正松手：稍短延迟即可
      armShowAfterQuiet(nativeSelectRef.current ? 350 : 120)
    }

    const onContextMenu = (event: Event) => {
      event.preventDefault()
    }

    const onSelectionChange = () => {
      const next = readSelectionMenu() ?? readEditableSelectionMenu()
      if (!next) {
        lastSelKeyRef.current = ''
        if (!pressingMenuRef.current) hideBubble()
        return
      }

      const key = `${next.text}@${Math.round(next.top)},${Math.round(next.left)}`
      const moved = key !== lastSelKeyRef.current
      lastSelKeyRef.current = key

      if (moved) {
        // 选区在变 = 还在拖 / 放大镜还在：藏气泡并重新计时
        hideBubble()
      }

      if (fingerDownRef.current) {
        // DOM 手指还在：只藏，不预约弹出
        return
      }

      // 手指已离开 DOM（含 cancel 后）：靠「选区安静」弹出
      armShowAfterQuiet(nativeSelectRef.current ? 400 : 200)
    }

    const passive = { passive: true } as const
    document.addEventListener('touchstart', onFingerDown, passive)
    document.addEventListener('pointerdown', onFingerDown, passive)
    document.addEventListener('touchend', onFingerUp, passive)
    document.addEventListener('mouseup', onFingerUp, passive)
    document.addEventListener('pointerup', onFingerUp, passive)
    document.addEventListener('touchcancel', onTouchCancel, passive)
    document.addEventListener('pointercancel', onTouchCancel, passive)
    document.addEventListener('contextmenu', onContextMenu, { capture: true })
    document.addEventListener('selectionchange', onSelectionChange)
    window.addEventListener('scroll', hideBubble, true)
    window.addEventListener('resize', hideBubble)

    return () => {
      document.removeEventListener('touchstart', onFingerDown)
      document.removeEventListener('pointerdown', onFingerDown)
      document.removeEventListener('touchend', onFingerUp)
      document.removeEventListener('mouseup', onFingerUp)
      document.removeEventListener('pointerup', onFingerUp)
      document.removeEventListener('touchcancel', onTouchCancel)
      document.removeEventListener('pointercancel', onTouchCancel)
      document.removeEventListener('contextmenu', onContextMenu, {
        capture: true,
      } as EventListenerOptions)
      document.removeEventListener('selectionchange', onSelectionChange)
      window.removeEventListener('scroll', hideBubble, true)
      window.removeEventListener('resize', hideBubble)
      clearShowTimer()
      if (hideTimerRef.current != null) window.clearTimeout(hideTimerRef.current)
    }
  }, [armShowAfterQuiet, clearShowTimer, hideBubble])

  const handleCopy = async () => {
    if (!menu?.text) return
    const ok = await writeClipboard(menu.text)
    showToast(ok ? '已复制' : '复制失败，请重试')
    window.getSelection()?.removeAllRanges()
    const active = document.activeElement
    if (
      active instanceof HTMLInputElement ||
      active instanceof HTMLTextAreaElement
    ) {
      const end = active.selectionEnd ?? active.value.length
      active.setSelectionRange(end, end)
    }
    pressingMenuRef.current = false
    hideBubble()
  }

  if (!menu) return null

  return createPortal(
    <div
      data-selection-copy-menu=""
      role="menu"
      aria-label="文本操作"
      className={[
        'pointer-events-auto fixed z-[9999] -translate-x-1/2',
        'rounded-xl border border-[#e9e9e7] bg-white px-1 py-1 shadow-paper-sm',
        'transition-[opacity,transform] duration-150 ease-out',
        visible
          ? 'scale-100 opacity-100'
          : 'pointer-events-none scale-95 opacity-0',
      ].join(' ')}
      style={{ top: menu.top, left: menu.left }}
      onPointerDown={(event) => {
        pressingMenuRef.current = true
        event.preventDefault()
        event.stopPropagation()
      }}
      onPointerUp={(event) => {
        event.stopPropagation()
      }}
      onPointerCancel={() => {
        pressingMenuRef.current = false
      }}
    >
      <button
        type="button"
        role="menuitem"
        className="min-h-9 min-w-[4.5rem] rounded-lg px-3 text-sm font-light text-ink transition-opacity active:opacity-60"
        onPointerDown={(event) => {
          pressingMenuRef.current = true
          event.preventDefault()
          event.stopPropagation()
        }}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          void handleCopy()
        }}
      >
        复制
      </button>
    </div>,
    document.body,
  )
}
