import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { DROPDOWN_PANEL } from './dropdownStyles'

export type LineSelectOption = {
  value: string
  label: string
}

type LineSelectProps = {
  value: string
  onChange: (value: string) => void
  options: readonly LineSelectOption[]
  placeholder?: string
  allowClear?: boolean
}

type MenuEntry = LineSelectOption & { clear?: boolean }

export default function LineSelect({
  value,
  onChange,
  options,
  placeholder = '请选择',
  allowClear = true,
}: LineSelectProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  const selected = options.find((option) => option.value === value)
  const entries: MenuEntry[] = [
    ...options,
    ...(allowClear && value ? [{ value: '', label: '清除', clear: true }] : []),
  ]

  useEffect(() => {
    if (!open) return

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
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

  return (
    <div ref={rootRef} className="relative block">
      <button
        type="button"
        className={`box-border flex h-8 w-full min-w-0 items-center border-0 border-b bg-transparent px-0 py-0 pr-6 text-left text-sm font-light leading-none transition-colors duration-500 ease-in-out focus:outline-none ${
          open ? 'border-gray-400' : 'border-gray-200 focus:border-b-gray-400'
        } ${selected ? 'text-[#37352f]' : 'text-[#9b9a97]'}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => (open ? setOpen(false) : openMenu(false))}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
      </button>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path d="M7 10l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {open ? (
        <div id={listId} role="listbox" className={DROPDOWN_PANEL}>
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
                    ? 'text-[#9b9a97]'
                    : selectedOption
                      ? 'text-[#37352f]'
                      : 'text-[#787774]'
                } ${active ? 'border-b-gray-200' : ''}`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(entry.value)}
              >
                {entry.label}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
