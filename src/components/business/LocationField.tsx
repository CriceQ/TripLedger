/**
 * @file 地点自动完成输入
 * @description
 * 只匹配本地城市库，不请求网络，因此没有接口异常分支。
 * 键盘上下循环高亮，Enter 确认；组字期间不拦截方向键和回车，避免打断中文输入。
 * 点选时阻止 mousedown 的默认行为，否则输入框先失焦、列表关掉、click 丢失。
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { searchPlaces } from '@/data/cities'
import { DROPDOWN_PANEL } from '@/components/ui/dropdownStyles'

type LocationFieldProps = {
  value: string
  onChange: (value: string) => void
  /** 无值时的占位文案。 */
  placeholder?: string
}

/**
 * @description 地点自动完成：本地城市库模糊匹配，支持键盘上下选择与 Enter 确认。
 * @param props.value 当前地点文本
 * @param props.onChange 输入或选中后回写
 * @param props.placeholder 占位符，默认「城市/地点」
 * @returns 带联想列表的地点输入；有值时附带清除
 */
export default function LocationField({
  value,
  onChange,
  placeholder = '城市/地点',
}: LocationFieldProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  // 按输入即时过滤；空输入时 matches 可能为空，列表不展示。
  const matches = useMemo(() => searchPlaces(value), [value])
  const showList = open && matches.length > 0

  // 关键词变化后把高亮重置到首项，避免索引越界指向错误城市。
  useEffect(() => {
    setActiveIndex(0)
  }, [value])

  // 打开时：点击外部 / Escape 关闭，防止遮罩挡后续操作。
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

  function choose(name: string) {
    onChange(name)
    setOpen(false)
  }

  function onInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    // IME 组字中不拦截方向键/回车，否则中文输入会被打断。
    if (event.nativeEvent.isComposing) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!matches.length) return
      setOpen(true)
      setActiveIndex((index) => (index + 1) % matches.length)
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!matches.length) return
      setOpen(true)
      // + length 再取模，避免 index-1 为负时 JS 取模仍为负。
      setActiveIndex((index) => (index - 1 + matches.length) % matches.length)
      return
    }

    if (event.key === 'Enter' && showList) {
      event.preventDefault()
      const place = matches[activeIndex]
      // 索引越界（列表瞬间变空）时不写入，避免把 undefined 当成地点
      if (place) choose(place.name)
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} className="relative block">
      <input
        className={`w-full min-w-0 border-b bg-transparent py-1.5 font-light text-[#4a5568] transition-colors duration-500 ease-in-out placeholder:font-light placeholder:text-[#9ca3af] focus:outline-none ${
          // 有值时预留清除按钮宽度，防止文字与「清除」重叠。
          value ? 'pr-12' : 'pr-0'
        } ${open ? 'border-[#4a5568]' : 'border-[#d4d4cf] focus:border-b-gray-400'}`}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        placeholder={placeholder}
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onInputKeyDown}
      />
      {value ? (
        <button
          type="button"
          className="absolute top-1/2 right-0 -translate-y-1/2 text-xs font-light text-[#9ca3af]"
          onClick={() => {
            onChange('')
            setOpen(false)
          }}
        >
          清除
        </button>
      ) : null}
      {showList ? (
        <div id={listId} role="listbox" className={DROPDOWN_PANEL}>
          {matches.map((place, index) => {
            const selected = place.name === value
            const active = index === activeIndex
            return (
              <button
                key={place.code}
                type="button"
                role="option"
                aria-selected={selected}
                className={`flex min-h-11 w-full items-center justify-between gap-3 border-b border-transparent px-3 text-left text-base font-light focus:outline-none ${
                  selected ? 'text-[#37352f]' : 'text-[#787774]'
                } ${active ? 'border-b-[#4a5568]/40' : ''}`}
                onMouseEnter={() => setActiveIndex(index)}
                // mousedown 默认会抢焦点导致 input blur、列表先关；阻止后才能点选。
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(place.name)}
              >
                <span className="truncate">{place.name}</span>
                <span className="shrink-0 text-xs font-light text-[#9ca3af]">{place.province}</span>
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
