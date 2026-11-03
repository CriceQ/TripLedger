import { useEffect, useMemo, useRef, useState } from 'react'
import { searchPlaces } from '../data/cities'
import CenterModal from './CenterModal'
import { DROPDOWN_PANEL } from './dropdownStyles'
import { showToast } from './Toast'
import WheelSelect from './WheelSelect'

const lineField =
  'w-full min-w-0 border-b border-[#d4d4cf]/80 bg-transparent px-0 py-1.5 font-light text-[#4a5568] focus:outline-none focus:border-b-gray-400'

type TripPillsProps = {
  trips: readonly string[]
  value: string | null
  onChange: (name: string) => void
  onCreateTrip?: (name: string) => void
}

function tripCityLabel(name: string) {
  return (
    name
      .replace(/(\d{4}年\d{1,2}月)$/, '')
      .replace(/\|+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || name
  )
}

function currentYearMonth() {
  const now = new Date()
  return { year: String(now.getFullYear()), month: String(now.getMonth() + 1) }
}

function bareCityName(name: string) {
  return name.replace(/(特别行政区|自治州|地区|盟|市|区|县)$/, '')
}

function SearchIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16.5 16.5 20 20" strokeLinecap="round" />
    </svg>
  )
}

export default function TripPills({ trips, value, onChange, onCreateTrip }: TripPillsProps) {
  const [creating, setCreating] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [city, setCity] = useState('')
  const [cityOpen, setCityOpen] = useState(false)
  const [year, setYear] = useState(() => currentYearMonth().year)
  const [month, setMonth] = useState(() => currentYearMonth().month)
  const cityRef = useRef<HTMLDivElement>(null)
  const searchWrapRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const selectedRef = useRef<HTMLButtonElement>(null)
  const cityMatches = cityOpen ? searchPlaces(city) : []
  const queryTrimmed = query.trim()
  const dropdownOpen = searchOpen && queryTrimmed.length > 0

  const filteredTrips = useMemo(() => {
    const q = queryTrimmed.toLowerCase()
    if (!q) return trips
    return trips.filter((name) => {
      const label = tripCityLabel(name).toLowerCase()
      return label.includes(q) || name.toLowerCase().includes(q)
    })
  }, [trips, queryTrimmed])

  useEffect(() => {
    if (searchOpen || dropdownOpen) return
    selectedRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' })
  }, [value, searchOpen, dropdownOpen])

  useEffect(() => {
    if (!searchOpen) return
    searchInputRef.current?.focus()
    function onPointerDown(event: MouseEvent) {
      if (!searchWrapRef.current?.contains(event.target as Node)) {
        setQuery('')
        setSearchOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [searchOpen])

  useEffect(() => {
    if (!cityOpen) return
    function onPointerDown(event: MouseEvent) {
      if (!cityRef.current?.contains(event.target as Node)) setCityOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [cityOpen])

  function selectTrip(name: string) {
    onChange(name)
    setQuery('')
    setSearchOpen(false)
  }

  function openCreate() {
    const current = currentYearMonth()
    setYear(current.year)
    setMonth(current.month)
    setCity('')
    setCityOpen(false)
    setCreating(true)
  }

  function closeCreate() {
    setCreating(false)
    setCity('')
    setCityOpen(false)
  }

  function confirmCreate() {
    const place = bareCityName(city.trim())
    if (!place) {
      showToast('请输入城市名')
      return
    }
    const name = `${place}${year}年${Number(month)}月`
    onCreateTrip?.(name)
    closeCreate()
    onChange(name)
  }

  const yearOptions = Array.from({ length: 11 }, (_, index) => {
    const option = String(2020 + index)
    return { value: option, label: `${option}年` }
  })
  const monthOptions = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: `${index + 1}月`,
  }))

  const pillBase =
    'shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-light whitespace-nowrap transition-colors duration-300'
  const iconBtn =
    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d4d4cf]/40 text-[#787774] active:opacity-70'

  return (
    <>
      <div ref={searchWrapRef} className="relative">
        {searchOpen ? (
          <>
            <label className="relative block">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[#9ca3af]">
                <SearchIcon />
              </span>
              <input
                ref={searchInputRef}
                className="w-full min-w-0 rounded-full border border-[#d4d4cf]/80 bg-white/70 py-1.5 pr-4 pl-9 text-sm font-light text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400"
                type="search"
                placeholder="搜索行程"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setQuery('')
                    setSearchOpen(false)
                  }
                }}
              />
            </label>
            {dropdownOpen ? (
              <div className={DROPDOWN_PANEL}>
                {filteredTrips.length === 0 ? (
                  <p className="px-3 py-3 text-xs font-light text-[#9ca3af]">没有匹配的行程</p>
                ) : (
                  filteredTrips.map((name) => {
                    const selected = name === value
                    return (
                      <button
                        key={name}
                        type="button"
                        className={`flex min-h-11 w-full items-center px-3 text-left text-sm font-light ${
                          selected ? 'bg-[#4a5568]/5 text-[#4a5568]' : 'text-[#4a5568]'
                        }`}
                        onMouseDown={(event) => {
                          event.preventDefault()
                          selectTrip(name)
                        }}
                      >
                        {tripCityLabel(name)}
                      </button>
                    )
                  })
                )}
              </div>
            ) : null}
          </>
        ) : (
          <div className="flex items-center gap-3">
            <div
              className="scrollbar-hide min-w-0 flex-1 overflow-x-auto"
              style={{
                maskImage:
                  'linear-gradient(to right, #000 0%, #000 calc(100% - 28px), transparent)',
                WebkitMaskImage:
                  'linear-gradient(to right, #000 0%, #000 calc(100% - 28px), transparent)',
              }}
            >
              <div className="flex w-max gap-2 pr-6">
                {trips.map((name) => {
                  const selected = name === value
                  return (
                    <button
                      key={name}
                      ref={selected ? selectedRef : undefined}
                      type="button"
                      className={`${pillBase} ${
                        selected
                          ? 'border-transparent bg-[#4a5568]/10 text-[#4a5568]'
                          : 'border-[#d4d4cf]/40 bg-transparent text-[#787774]'
                      }`}
                      onClick={() => onChange(name)}
                    >
                      {tripCityLabel(name)}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                aria-label="搜索行程"
                className={iconBtn}
                onClick={() => setSearchOpen(true)}
              >
                <SearchIcon />
              </button>
              <button
                type="button"
                aria-label="新建行程"
                className={iconBtn}
                onClick={openCreate}
              >
                +
              </button>
            </div>
          </div>
        )}
      </div>

      <CenterModal
        open={creating}
        title="新建行程"
        onClose={closeCreate}
        onConfirm={confirmCreate}
        overflowVisible
      >
        <div className="px-5 pb-2 pt-2">
          <div ref={cityRef} className="relative z-20">
            <span className="mb-1.5 block text-xs font-light text-[#787774]">城市</span>
            <input
              className={lineField}
              type="text"
              placeholder="城市名"
              value={city}
              autoFocus
              onChange={(event) => {
                setCity(event.target.value)
                setCityOpen(true)
              }}
              onFocus={() => setCityOpen(true)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
              }}
            />
            {cityMatches.length > 0 ? (
              <div className={DROPDOWN_PANEL}>
                {[
                  ...new Map(
                    cityMatches.map((place) => {
                      const label = bareCityName(place.name)
                      return [`${label}\u0000${place.province}`, { place, label }] as const
                    }),
                  ).values(),
                ].map(({ place, label }) => {
                  const selected = label === city || place.name === city
                  return (
                    <button
                      key={`${label}-${place.province}-${place.code}`}
                      type="button"
                      className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-base font-light ${
                        selected ? 'text-[#37352f]' : 'text-[#787774]'
                      }`}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setCity(label)
                        setCityOpen(false)
                      }}
                    >
                      <span className="truncate">{label}</span>
                      <span className="shrink-0 text-xs font-light text-[#9ca3af]">
                        {place.province}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>
          <div className="relative z-10 mt-5 grid grid-cols-2 gap-4">
            <div className="block min-w-0">
              <span className="mb-1.5 block text-xs font-light text-[#787774]">年份</span>
              <WheelSelect title="选择年份" options={yearOptions} value={year} onChange={setYear} />
            </div>
            <div className="block min-w-0">
              <span className="mb-1.5 block text-xs font-light text-[#787774]">月份</span>
              <WheelSelect
                title="选择月份"
                options={monthOptions}
                value={month}
                onChange={setMonth}
                infinite
              />
            </div>
          </div>
        </div>
      </CenterModal>
    </>
  )
}
