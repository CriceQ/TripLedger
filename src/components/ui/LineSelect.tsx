// size-exempt: 下划线选择器触发与选项面板一体，强相关不宜再拆
/**
 * @file 下划线单选（支付方式、时间筛选等）
 * @description
 * 外观贴近输入框。菜单经 Portal 挂到 body，避免记账表单 overflow 裁切；
 * 面板限高 max-h-48，内部可滚。
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  DROPDOWN_PANEL,
  DROPDOWN_PANEL_FIXED,
} from '@/components/ui/dropdownStyles'

/**
 * @description 下拉选项：value 写入表单，label 仅展示。
 */
export type LineSelectOption = {
  value: string
  label: string
}

type LineSelectProps = {
  value: string
  onChange: (value: string) => void
  options: readonly LineSelectOption[]
  placeholder?: string
  /** 有值时是否在菜单末尾追加「清除」项。 */
  allowClear?: boolean
  /** line=下划线触发条；block=卡片内嵌、左图标无底线 */
  variant?: 'line' | 'block'
}

/** 菜单项；clear 标记用于末尾清空入口的样式与 key。 */
type MenuEntry = LineSelectOption & { clear?: boolean }

type PanelPos = { top: number; left: number; width: number }

/**
 * @description 下划线风格单选：外观贴近输入框，用于支付方式、时间筛选等。
 */
export default function LineSelect({
  value,
  onChange,
  options,
  placeholder = '请选择',
  allowClear = true,
  variant = 'line',
}: LineSelectProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [panelPos, setPanelPos] = useState<PanelPos | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const isBlock = variant === 'block'

  const selected = options.find((option) => option.value === value)
  const entries: MenuEntry[] = [
    ...options,
    ...(allowClear && value ? [{ value: '', label: '清除', clear: true }] : []),
  ]

  useLayoutEffect(() => {
    if (!open || !rootRef.current) {
      setPanelPos(null)
      return
    }
    function place() {
      const trigger = rootRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const gap = 4
      const maxH = 192 // max-h-48
      const spaceBelow = window.innerHeight - rect.bottom - gap
      const panelH = Math.min(maxH, entries.length * 44 + 8)
      const openUp = spaceBelow < panelH && rect.top > spaceBelow
      const width = Math.max(rect.width, 120)
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
      setPanelPos({
        top: openUp
          ? Math.max(8, rect.top - gap - panelH)
          : rect.bottom + gap,
        left,
        width,
      })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, entries.length])

  useEffect(() => {
    if (!open) return

    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (rootRef.current?.contains(target)) return
      if (panelRef.current?.contains(target)) return
      setOpen(false)
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function openMenu(fromKeyboard: boolean) {
    const current = options.findIndex((option) => option.value === value)
    setActiveIndex(fromKeyboard ? (current >= 0 ? current : 0) : current)
    setOpen(true)
  }

  function choose(next: string) {
    onChange(next)
    setOpen(false)
  }

  function onTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (!open && (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      openMenu(true)
      return
    }
    if (!open) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (index < 0 ? 0 : (index + 1) % entries.length))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) =>
        index < 0 ? entries.length - 1 : (index - 1 + entries.length) % entries.length,
      )
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const entry = entries[activeIndex]
      if (entry) choose(entry.value)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
    }
  }

  const list = (
    <div
      ref={panelRef}
      id={listId}
      role="listbox"
      className={isBlock ? DROPDOWN_PANEL_FIXED : DROPDOWN_PANEL}
      style={
        isBlock && panelPos
          ? { top: panelPos.top, left: panelPos.left, width: panelPos.width }
          : undefined
      }
    >
      {entries.map((entry, index) => {
        const selectedOption = !entry.clear && entry.value === value
        const active = activeIndex >= 0 && index === activeIndex
        return (
          <button
            key={entry.clear ? '__clear__' : entry.value}
            type="button"
            role="option"
            aria-selected={selectedOption}
            className={`flex min-h-11 w-full items-center border-b border-transparent px-3 text-left text-base font-light focus:outline-none ${
              entry.clear
                ? 'text-mute-warm-soft'
                : selectedOption
                  ? 'text-ink-body'
                  : 'text-mute-warm'
            } ${active ? 'border-b-gray-200' : ''}`}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => choose(entry.value)}
          >
            {entry.label}
          </button>
        )
      })}
    </div>
  )

  return (
    <div ref={rootRef} className="relative block w-full min-w-0">
      <button
        type="button"
        className={
          isBlock
            ? `box-border flex min-h-11 w-full min-w-0 items-center gap-1.5 bg-transparent px-3 py-2.5 text-left text-sm font-light leading-none focus:outline-none active:opacity-70 ${
                selected ? 'text-ink-body' : 'text-mute-warm-soft'
              }`
            : `box-border flex h-8 w-full min-w-0 items-center border-0 border-b bg-transparent px-0 py-0 pr-6 text-left text-sm font-light leading-none transition-colors duration-500 ease-in-out focus:outline-none ${
                open ? 'border-ink-soft' : 'border-hairline/40 focus:border-b-ink-soft'
              } ${selected ? 'text-ink-body' : 'text-mute-warm-soft'}`
        }
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => (open ? setOpen(false) : openMenu(false))}
        onKeyDown={onTriggerKeyDown}
      >
        {isBlock ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 shrink-0 text-mute"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <rect x="3" y="7" width="18" height="12" rx="2" />
            <path d="M3 11h18" strokeLinecap="round" />
            <circle cx="16.5" cy="15" r="1" fill="currentColor" stroke="none" />
          </svg>
        ) : null}
        <span className="min-w-0 truncate">{selected?.label ?? placeholder}</span>
      </button>
      {isBlock ? null : (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-mute-soft"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path d="M7 10l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {open && isBlock && panelPos
        ? createPortal(list, document.body)
        : open && !isBlock
          ? list
          : null}
    </div>
  )
}
