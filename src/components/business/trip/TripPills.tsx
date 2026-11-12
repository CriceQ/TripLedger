// size-exempt: 行程胶囊滚动/搜索/+新建模态一体，强相关不宜再拆
/** @file 行程胶囊条：右固定搜索；标签末尾「+ 新建」打开 CreateTripModal */
import { useEffect, useMemo, useRef, useState } from 'react'
import CreateTripModal from '@/components/business/trip/CreateTripModal'
import TripCityPickModal from '@/components/business/trip/TripCityPickModal'
import TripPillSearch from '@/components/business/trip/TripPillSearch'
import {
  tripCityLabel,
  tripPeriodLabel,
  tripPickLabel,
  tripsForCity,
} from '@/components/business/trip/tripPillLabels'
import { showToast } from '@/components/ui/Toast'
import { registerModalDismiss } from '@/hooks/modalDismissGate'

type TripPillsProps = {
  trips: readonly string[]
  value: string | null
  onChange: (name: string) => void
  onCreateTrip?: (name: string, budget?: number | null) => void
  /** 日常账本：隐藏新建，按月份胶囊展示 */
  dailyMode?: boolean
}

const pillBase =
  'shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition-colors duration-200'
const iconBtn =
  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-ink-soft shadow-paper-sm transition-[transform,background-color] active:scale-95 active:bg-gray-50'

/** @description 行程胶囊条：搜索在右；旅行可新建，日常按月切换。 */
export default function TripPills({
  trips,
  value,
  onChange,
  onCreateTrip,
  dailyMode = false,
}: TripPillsProps) {
  const [creating, setCreating] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [pickCity, setPickCity] = useState<string | null>(null)
  const searchWrapRef = useRef<HTMLDivElement>(null)
  const selectedRef = useRef<HTMLButtonElement>(null)
  const pickSiblings = useMemo(
    () => (pickCity ? tripsForCity(trips, pickCity) : []),
    [trips, pickCity],
  )

  const monthPills = useMemo(() => {
    if (!dailyMode) return [] as { name: string; label: string }[]
    return [...trips]
      .slice()
      .sort((a, b) => {
        const pa = tripPeriodLabel(a) ?? a
        const pb = tripPeriodLabel(b) ?? b
        return pb.localeCompare(pa, 'zh')
      })
      .map((name) => ({
        name,
        label: tripPeriodLabel(name) ?? tripCityLabel(name),
      }))
  }, [trips, dailyMode])

  const { cityCounts, uniqueCityPills } = useMemo(() => {
    const map = new Map<string, number>()
    const seen = new Set<string>()
    const cities: string[] = []
    for (const name of trips) {
      const city = tripCityLabel(name)
      map.set(city, (map.get(city) ?? 0) + 1)
      if (seen.has(city)) continue
      seen.add(city)
      cities.push(city)
    }
    return { cityCounts: map, uniqueCityPills: cities }
  }, [trips])

  useEffect(() => {
    if (searchOpen) return
    selectedRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' })
  }, [value, searchOpen])

  function closeSearch() {
    setQuery('')
    setSearchOpen(false)
  }

  useEffect(() => {
    if (!searchOpen) return
    function onPointerDown(event: MouseEvent) {
      if (!searchWrapRef.current?.contains(event.target as Node)) closeSearch()
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [searchOpen])

  useEffect(() => {
    if (!searchOpen) return
    return registerModalDismiss(closeSearch)
  }, [searchOpen])

  function selectTrip(name: string, { toast = true }: { toast?: boolean } = {}) {
    const next = name.trim()
    if (!next) return
    const changed = next !== (value ?? '').trim()
    onChange(next)
    closeSearch()
    setPickCity(null)
    if (!toast || !changed) return
    const cityLabel = tripCityLabel(next)
    const period = tripPeriodLabel(next)
    showToast(period ? `已切换至「${cityLabel} · ${period}」` : `已切换至「${cityLabel}」`)
  }

  function handleCityPillClick(cityLabel: string) {
    const siblings = tripsForCity(trips, cityLabel)
    if (siblings.length <= 1) {
      selectTrip(siblings[0] ?? cityLabel)
      return
    }
    setPickCity(cityLabel)
  }

  if (searchOpen) {
    return (
      <TripPillSearch
        trips={trips}
        value={value}
        query={query}
        onQueryChange={setQuery}
        onClose={closeSearch}
        onSelect={selectTrip}
        wrapRef={searchWrapRef}
      />
    )
  }

  return (
    <>
      <div className="flex items-center gap-2">
        {/* 日常：月份胶囊；旅行：城市胶囊。右侧固定搜索（旅行另有新建） */}
        <div className="scrollbar-hide min-w-0 flex-1 overflow-x-auto py-0.5">
          <div className="flex w-max items-center gap-1.5">
            {dailyMode
              ? monthPills.map((pill) => {
                  const selected = value != null && value.trim() === pill.name
                  return (
                    <button
                      key={pill.name}
                      ref={selected ? selectedRef : undefined}
                      type="button"
                      className={`${pillBase} ${
                        selected
                          ? 'bg-white font-semibold text-ink-deep shadow-paper-sm'
                          : 'bg-[#f3f4f6] font-light text-ink-soft shadow-none'
                      }`}
                      onClick={() => selectTrip(pill.name)}
                    >
                      {pill.label}
                    </button>
                  )
                })
              : uniqueCityPills.map((cityLabel) => {
                  const selected =
                    value != null && tripCityLabel(value) === cityLabel
                  const multi = (cityCounts.get(cityLabel) ?? 0) > 1
                  return (
                    <button
                      key={cityLabel}
                      ref={selected ? selectedRef : undefined}
                      type="button"
                      className={`${pillBase} ${
                        selected
                          ? 'bg-white font-semibold text-ink-deep shadow-paper-sm'
                          : 'bg-[#f3f4f6] font-light text-ink-soft shadow-none'
                      }`}
                      onClick={() => handleCityPillClick(cityLabel)}
                    >
                      {cityLabel}
                      {multi ? (
                        <span
                          className="ml-0.5 font-light text-mute"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                      ) : null}
                    </button>
                  )
                })}
          </div>
        </div>
        <div className="relative flex shrink-0 items-center gap-2 self-center pl-1">
          <div
            className="pointer-events-none absolute inset-y-0 -left-5 w-5 bg-gradient-to-l from-canvas to-transparent"
            aria-hidden
          />
          <button
            type="button"
            aria-label={dailyMode ? '搜索月份' : '搜索行程'}
            className={iconBtn}
            onClick={() => setSearchOpen(true)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-[1.125rem] w-[1.125rem]"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
            >
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16.5 16.5 20 20" strokeLinecap="round" />
            </svg>
          </button>
          {!dailyMode ? (
            <button
              type="button"
              aria-label="新建行程"
              className={iconBtn}
              onClick={() => setCreating(true)}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-[1.125rem] w-[1.125rem]"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.6}
                strokeLinecap="round"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          ) : null}
        </div>
      </div>

      <TripCityPickModal
        city={pickCity}
        trips={pickSiblings}
        value={value}
        pickLabel={tripPickLabel}
        onClose={() => setPickCity(null)}
        onSelect={selectTrip}
      />

      {!dailyMode ? (
        <CreateTripModal
          open={creating}
          onClose={() => setCreating(false)}
          onConfirm={(name, budget) => {
            onCreateTrip?.(name, budget)
            selectTrip(name, { toast: false })
            showToast(`已新建「${tripCityLabel(name)}」`)
          }}
        />
      ) : null}
    </>
  )
}
