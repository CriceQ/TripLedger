/** @file 新建行程弹窗（城市 + 年月 + 可选预算）；记账页 / 足迹页共用 */
import { useEffect, useRef, useState } from 'react'
import { searchPlaces } from '@/data/cities'
import CenterModal from '@/components/ui/CenterModal'
import { DROPDOWN_PANEL } from '@/components/ui/dropdownStyles'
import { showToast } from '@/components/ui/Toast'
import WheelSelect from '@/components/ui/WheelSelect'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency } from '@/hooks/useFx'
import { currencyLabel } from '@/utils/currencyDisplay'

const lineField =
  'w-full min-w-0 border-b border-[#d4d4cf]/80 bg-transparent px-0 py-1.5 font-light text-[#4a5568] focus:outline-none focus:border-b-gray-400'
const YEAR_OPTIONS = Array.from({ length: 11 }, (_, i) => {
  const y = String(2020 + i)
  return { value: y, label: `${y}年` }
})
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1),
  label: `${i + 1}月`,
}))

type CreateTripModalProps = {
  open: boolean
  onClose: () => void
  onConfirm: (name: string, budget?: number | null) => void
}

function currentYearMonth() {
  const now = new Date()
  return { year: String(now.getFullYear()), month: String(now.getMonth() + 1) }
}

function bareCityName(name: string) {
  return name.replace(/(特别行政区|自治州|地区|盟|市|区|县)$/, '')
}

function parseBudgetInput(raw: string): number | null | 'invalid' {
  const text = raw.trim()
  if (!text) return null
  const n = Number(text.replace(/,/g, ''))
  if (!Number.isFinite(n) || n < 0) return 'invalid'
  if (n === 0) return null
  return n
}

/** @description 新建行程：城市联想、年月滚轮、预算选填。 */
export default function CreateTripModal({ open, onClose, onConfirm }: CreateTripModalProps) {
  const currencyMode = useCurrencyDisplayMode()
  const baseCurrency = useBaseCurrency()
  const budgetUnit = currencyLabel(baseCurrency, currencyMode)
  const [city, setCity] = useState('')
  const [cityOpen, setCityOpen] = useState(false)
  const [budgetText, setBudgetText] = useState('')
  const [year, setYear] = useState(() => currentYearMonth().year)
  const [month, setMonth] = useState(() => currentYearMonth().month)
  const cityRef = useRef<HTMLDivElement>(null)
  const cityMatches = cityOpen ? searchPlaces(city) : []

  useEffect(() => {
    if (!open) return
    const current = currentYearMonth()
    setYear(current.year)
    setMonth(current.month)
    setCity('')
    setBudgetText('')
    setCityOpen(false)
  }, [open])

  useEffect(() => {
    if (!cityOpen) return
    function onPointerDown(event: MouseEvent) {
      if (!cityRef.current?.contains(event.target as Node)) setCityOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [cityOpen])

  function handleConfirm() {
    const place = bareCityName(city.trim())
    if (!place) {
      showToast('请输入城市名')
      return
    }
    const budget = parseBudgetInput(budgetText)
    if (budget === 'invalid') {
      showToast('请输入有效的预算金额')
      return
    }
    onConfirm(`${place}${year}年${Number(month)}月`, budget)
    onClose()
  }

  return (
    <CenterModal
      open={open}
      title="新建行程"
      onClose={onClose}
      onConfirm={handleConfirm}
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
            autoFocus={open}
            onChange={(event) => {
              setCity(event.target.value)
              setCityOpen(true)
            }}
            onFocus={() => setCityOpen(true)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault()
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
              ].map(({ place, label }) => (
                <button
                  key={`${label}-${place.province}-${place.code}`}
                  type="button"
                  className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-base font-light ${
                    label === city || place.name === city ? 'text-[#37352f]' : 'text-[#787774]'
                  }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setCity(label)
                    setCityOpen(false)
                  }}
                >
                  <span className="truncate">{label}</span>
                  <span className="shrink-0 text-xs font-light text-[#9ca3af]">{place.province}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="relative z-10 mt-5 grid grid-cols-2 gap-4">
          <div className="block min-w-0">
            <span className="mb-1.5 block text-xs font-light text-[#787774]">年份</span>
            <WheelSelect title="选择年份" options={YEAR_OPTIONS} value={year} onChange={setYear} />
          </div>
          <div className="block min-w-0">
            <span className="mb-1.5 block text-xs font-light text-[#787774]">月份</span>
            <WheelSelect
              title="选择月份"
              options={MONTH_OPTIONS}
              value={month}
              onChange={setMonth}
              infinite
            />
          </div>
        </div>
        <label className="relative z-0 mt-5 block">
          <span className="mb-1.5 block text-xs font-light text-[#787774]">
            行程预算（选填 · {budgetUnit}）
          </span>
          <div className="relative">
            <input
              className={`${lineField} pr-12`}
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              placeholder="按基准币种填写"
              value={budgetText}
              onChange={(event) => setBudgetText(event.target.value)}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1.5 right-0 text-sm font-light tabular-nums text-[#94a3b8]"
            >
              {budgetUnit}
            </span>
          </div>
        </label>
      </div>
    </CenterModal>
  )
}
