/**
 * @file 下划线单选（支付方式、时间筛选等）
 * @description
 * 外观贴近输入框，高度与记账表单下划线行对齐，并排时不会一高一矮。
 * 键盘打开时高亮落在当前项，方便继续上下；鼠标打开保留 -1，避免误高亮第一项。
 * 有值且允许清除时才在菜单末尾加「清除」，空状态不再出现清空入口。
 */
import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { DROPDOWN_PANEL } from '@/components/ui/dropdownStyles'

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
}

/** 菜单项；clear 标记用于末尾清空入口的样式与 key。 */
type MenuEntry = LineSelectOption & { clear?: boolean }

/**
 * @description 下划线风格单选：外观贴近输入框，用于支付方式、时间筛选等。
 * @param props.value 当前选中值
 * @param props.onChange 选择或清除后回调
 * @param props.options 选项列表
 * @param props.placeholder 未选时的占位
 * @param props.allowClear 是否允许清空（默认 true）
 * @returns 下划线触发条；打开时附带列表
 */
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
  // 仅在有值且允许清除时追加清空项，避免空状态再出现「清除」。
  const entries: MenuEntry[] = [
    ...options,
    ...(allowClear && value ? [{ value: '', label: '清除', clear: true }] : []),
  ]

  // 菜单打开时才监听外部点击与 Escape；关闭不挂监听，避免全局事件常驻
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

  /**
   * 打开菜单时同步高亮：键盘打开落在当前项（便于继续上下）；
   * 鼠标打开保留 findIndex（可能为 -1），避免误高亮首项。
   */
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
      // index < 0（鼠标打开未选中）时先落到 0，再循环。
      setActiveIndex((index) => (index < 0 ? 0 : (index + 1) % entries.length))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      // 未高亮时上键落到末项（含「清除」），与下键落到首项对称；+ length 再取模，避免负数取模仍为负
      setActiveIndex((index) =>
        index < 0 ? entries.length - 1 : (index - 1 + entries.length) % entries.length,
      )
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const entry = entries[activeIndex]
      // activeIndex 为 -1（鼠标打开未高亮）或越界时不提交，避免误选第一项
      if (entry) choose(entry.value)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} className="relative block">
      {/* h-8 与记账表单下划线行同高，并排时不会一高一矮；pr-6 给右侧箭头留空 */}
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
        {/* 当前值不在选项里时回落占位，避免按钮空白 */}
        <span className="truncate">{selected?.label ?? placeholder}</span>
      </button>
      {/* 线宽 1.5 与全站细描边图标一致，避免默认 2px 过粗 */}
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
            // activeIndex 为 -1（鼠标打开未高亮）时不高亮任何行，避免误标第一项
            const active = activeIndex >= 0 && index === activeIndex
            return (
              <button
                // 清除项的 value 也是空串，单独 key，避免和真正的空值选项撞 key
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
