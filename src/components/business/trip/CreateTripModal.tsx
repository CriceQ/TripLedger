/** @file 新建行程弹窗（城市 + 年月 + 可选预算）；记账页 / 足迹页共用 */
import { useEffect, useRef, useState } from 'react'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'
import WheelSelect from '@/components/ui/WheelSelect'
import CreateTripCityField from '@/components/business/trip/CreateTripCityField'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency } from '@/hooks/useFx'
import { useLocateCity } from '@/hooks/useLocateCity'
import { currencyLabel } from '@/utils/currencyDisplay'
import {
  bareCityName,
  CREATE_TRIP_LINE_FIELD,
  currentYearMonth,
  focusInputEnd,
  MONTH_OPTIONS,
  monthlyDailyName,
  parseBudgetInput,
  resolveTripNameFromInput,
  YEAR_OPTIONS,
} from '@/components/business/trip/createTripModalHelpers'

type CreateTripModalProps = {
  open: boolean
  onClose: () => void
  onConfirm: (name: string, budget?: number | null) => void
}

/** @description 新建行程：城市联想、年月滚轮、预算选填；可一键填入日常名 / 定位城市。 */
export default function CreateTripModal({ open, onClose, onConfirm }: CreateTripModalProps) {
  const currencyMode = useCurrencyDisplayMode()
  const baseCurrency = useBaseCurrency()
  const budgetUnit = currencyLabel(baseCurrency, currencyMode)
  const { locating, locateCity } = useLocateCity()
  const [city, setCity] = useState('')
  const [cityOpen, setCityOpen] = useState(false)
  const [budgetText, setBudgetText] = useState('')
  const [year, setYear] = useState(() => currentYearMonth().year)
  const [month, setMonth] = useState(() => currentYearMonth().month)
  const [generating, setGenerating] = useState(false)
  const cityInputRef = useRef<HTMLInputElement>(null)
  const busy = locating || generating

  useEffect(() => {
    if (!open) return
    const current = currentYearMonth()
    setYear(current.year)
    setMonth(current.month)
    setCity('')
    setBudgetText('')
    setCityOpen(false)
    setGenerating(false)
  }, [open])

  function applyCityValue(next: string) {
    setCity(next)
    setCityOpen(false)
    requestAnimationFrame(() => focusInputEnd(cityInputRef.current, next))
  }

  function handleConfirm() {
    if (busy) return
    const tripName = resolveTripNameFromInput(city, year, month)
    if (!tripName) {
      showToast('请输入城市名')
      return
    }
    const budget = parseBudgetInput(budgetText)
    if (budget === 'invalid') {
      showToast('请输入有效的预算金额')
      return
    }
    onConfirm(tripName, budget)
    onClose()
  }

  /** 定位后把日常名填入输入框，不提交、不关窗 */
  async function handleGenerateMonthlyDaily() {
    if (busy) return
    setCityOpen(false)
    setGenerating(true)
    const located = await locateCity()
    const tripName = monthlyDailyName(year, month, bareCityName(located))
    setGenerating(false)
    applyCityValue(tripName)
  }

  /** 仅填入当前城市名；失败 Toast */
  async function handleLocatePin() {
    if (busy) return
    setCityOpen(false)
    const located = await locateCity()
    const place = bareCityName(located)
    if (!place) {
      showToast('定位失败，请检查权限或手动输入')
      return
    }
    applyCityValue(place)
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
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            className="inline-flex items-center rounded-full border border-[#d4d4cf]/70 bg-[#f8fafc] px-3 py-1.5 text-xs font-light text-[#4a5568] transition-opacity active:opacity-70 disabled:opacity-50"
            onClick={() => {
              void handleGenerateMonthlyDaily()
            }}
          >
            {generating ? '定位中…' : '按月份自动生成'}
          </button>
          <span className="text-[11px] font-light text-[#9ca3af]">填入名称后点确定</span>
        </div>
        <CreateTripCityField
          ref={cityInputRef}
          value={city}
          open={cityOpen}
          busy={busy}
          locating={locating && !generating}
          autoFocus={open}
          onChange={setCity}
          onOpenChange={setCityOpen}
          onPick={applyCityValue}
          onLocate={() => {
            void handleLocatePin()
          }}
        />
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
              className={`${CREATE_TRIP_LINE_FIELD} pr-12 placeholder:text-[#cbd5e1]`}
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              placeholder="例如：5000"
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
