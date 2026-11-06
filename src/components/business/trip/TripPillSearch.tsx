/**
 * @file 行程胶囊条的搜索态（输入框 + 结果下拉）
 */
import { useEffect, useRef } from 'react'
import { DROPDOWN_PANEL } from '@/components/ui/dropdownStyles'
import { tripCityLabel, tripPickLabel, tripsForCity } from '@/components/business/trip/tripPillLabels'

function SearchIcon({ className = 'h-[1.125rem] w-[1.125rem]' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16.5 16.5 20 20" strokeLinecap="round" />
    </svg>
  )
}

function CloseIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

type TripPillSearchProps = {
  trips: readonly string[]
  value: string | null
  query: string
  onQueryChange: (q: string) => void
  onClose: () => void
  onSelect: (name: string) => void
  wrapRef: React.RefObject<HTMLDivElement | null>
}

/** @description 搜索行程：全宽输入 + 匹配列表。 */
export default function TripPillSearch({
  trips,
  value,
  query,
  onQueryChange,
  onClose,
  onSelect,
  wrapRef,
}: TripPillSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const q = query.trim()
  const filtered = !q
    ? []
    : trips.filter((name) => {
        const label = tripCityLabel(name).toLowerCase()
        const needle = q.toLowerCase()
        return label.includes(needle) || name.toLowerCase().includes(needle)
      })
  const dropdownOpen = q.length > 0

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative block">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-center text-[#9ca3af]">
          <SearchIcon />
        </span>
        <input
          ref={inputRef}
          className="h-9 w-full min-w-0 rounded-full border border-[#d4d4cf]/80 bg-white/70 py-0 pl-10 pr-10 text-sm font-light leading-none text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400"
          type="text"
          inputMode="search"
          enterKeyHint="search"
          placeholder="搜索行程"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onClose()
          }}
        />
        <button
          type="button"
          aria-label="取消搜索"
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#94a3b8] transition-colors active:text-[#64748b]"
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>
      {dropdownOpen ? (
        <div className={DROPDOWN_PANEL}>
          {filtered.length === 0 ? (
            <p className="px-3 py-3 text-xs font-light text-[#9ca3af]">没有匹配的行程</p>
          ) : (
            filtered.map((name) => {
              const selected = name === value
              const cityLabel = tripCityLabel(name)
              const siblings = tripsForCity(trips, cityLabel)
              const period = tripPickLabel(name, siblings)
              return (
                <button
                  key={name}
                  type="button"
                  className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-sm font-light ${
                    selected ? 'bg-[#4a5568]/5 text-[#4a5568]' : 'text-[#4a5568]'
                  }`}
                  onMouseDown={(event) => {
                    event.preventDefault()
                    onSelect(name)
                  }}
                >
                  <span className="truncate">{cityLabel}</span>
                  {period !== cityLabel ? (
                    <span className="shrink-0 text-xs font-light text-[#9ca3af]">{period}</span>
                  ) : null}
                </button>
              )
            })
          )}
        </div>
      ) : null}
    </div>
  )
}
