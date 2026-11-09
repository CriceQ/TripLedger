/**
 * @file 新建行程「城市 / 行程名称」输入 + 定位 + 联想
 */
import { forwardRef, useEffect, useRef } from 'react'
import { searchPlaces } from '@/data/cities'
import { DROPDOWN_PANEL } from '@/components/ui/dropdownStyles'
import LocateCityButton from '@/components/business/trip/LocateCityButton'
import {
  bareCityName,
  CREATE_TRIP_LINE_FIELD,
} from '@/components/business/trip/createTripModalHelpers'

type CreateTripCityFieldProps = {
  value: string
  open: boolean
  busy: boolean
  locating: boolean
  autoFocus?: boolean
  onChange: (value: string) => void
  onOpenChange: (open: boolean) => void
  onPick: (label: string) => void
  onLocate: () => void
}

/** @description 城市/行程名输入框：右侧定位图标 + 下方联想列表。 */
const CreateTripCityField = forwardRef<HTMLInputElement, CreateTripCityFieldProps>(
  function CreateTripCityField(
    { value, open, busy, locating, autoFocus = false, onChange, onOpenChange, onPick, onLocate },
    ref,
  ) {
    const wrapRef = useRef<HTMLDivElement>(null)
    const suggestQuery =
      open && !busy && !value.includes('日常') && !value.includes('开销') && !/\d{4}年/.test(value)
        ? value
        : ''
    const cityMatches = suggestQuery ? searchPlaces(suggestQuery) : []

    useEffect(() => {
      if (!open) return
      function onPointerDown(event: MouseEvent) {
        if (!wrapRef.current?.contains(event.target as Node)) onOpenChange(false)
      }
      document.addEventListener('mousedown', onPointerDown)
      return () => document.removeEventListener('mousedown', onPointerDown)
    }, [open, onOpenChange])

    return (
      <div ref={wrapRef} className="relative z-20">
        <span className="mb-1.5 block text-xs font-light text-[#787774]">城市 / 行程名称</span>
        <div className="relative">
          <input
            ref={ref}
            className={`${CREATE_TRIP_LINE_FIELD} pr-8`}
            type="text"
            placeholder="城市名或完整行程名"
            value={value}
            autoFocus={autoFocus}
            disabled={busy}
            onChange={(event) => {
              onChange(event.target.value)
              onOpenChange(true)
            }}
            onFocus={() => {
              if (!busy) onOpenChange(true)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault()
            }}
          />
          <LocateCityButton locating={locating} disabled={busy} onLocate={onLocate} />
        </div>
        {cityMatches.length > 0 ? (
          <div className={DROPDOWN_PANEL}>
            {[
              ...new Map(
                cityMatches.map((place) => {
                  const label = bareCityName(place.name)
                  return [`${label}\u0000${place.province}`, { place, label }] as const
                }),
              ).values(),
            ].map(({ place, label }) => (
              <button
                key={`${label}-${place.province}-${place.code}`}
                type="button"
                className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-base font-light ${
                  label === value || place.name === value ? 'text-[#37352f]' : 'text-[#787774]'
                }`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onPick(label)}
              >
                <span className="truncate">{label}</span>
                <span className="shrink-0 text-xs font-light text-[#9ca3af]">{place.province}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    )
  },
)

export default CreateTripCityField
