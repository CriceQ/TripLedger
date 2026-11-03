import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { searchPlaces } from '../data/cities'
import { DROPDOWN_PANEL } from './dropdownStyles'

type LocationFieldProps = {
  value: string
  onChange: (value: string) => void
  placeholder?: string
}

export default function LocationField({
  value,
  onChange,
  placeholder = '城市/地点',
}: LocationFieldProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const matches = useMemo(() => searchPlaces(value), [value])
  const showList = open && matches.length > 0

  useEffect(() => {
    setActiveIndex(0)
  }, [value])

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
      setActiveIndex((index) => (index - 1 + matches.length) % matches.length)
      return
    }

    if (event.key === 'Enter' && showList) {
      event.preventDefault()
      const place = matches[activeIndex]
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
