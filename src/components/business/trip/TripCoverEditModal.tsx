import { useRef } from 'react'
import CenterModal from '@/components/ui/CenterModal'
import WheelSelect from '@/components/ui/WheelSelect'
import LocateCityButton from '@/components/business/trip/LocateCityButton'
import { showToast } from '@/components/ui/Toast'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency } from '@/hooks/useFx'
import { useLocateCity } from '@/hooks/useLocateCity'
import { currencyLabel } from '@/utils/currencyDisplay'
import {
  bareCityName,
  CREATE_TRIP_LINE_FIELD,
  focusInputEnd,
} from '@/components/business/trip/createTripModalHelpers'

type TripCoverEditModalProps = {
  open: boolean
  busy: boolean
  city: string
  year: string
  month: string
  budgetText: string
  onCityChange: (value: string) => void
  onYearChange: (value: string) => void
  onMonthChange: (value: string) => void
  onBudgetChange: (value: string) => void
  onClose: () => void
  onConfirm: () => void
}

/** 编辑行程：城市、年月、基准币预算（无汇率）；可一键定位城市。 */
export default function TripCoverEditModal({
  open,
  busy,
  city,
  year,
  month,
  budgetText,
  onCityChange,
  onYearChange,
  onMonthChange,
  onBudgetChange,
  onClose,
  onConfirm,
}: TripCoverEditModalProps) {
  const currencyMode = useCurrencyDisplayMode()
  const baseCurrency = useBaseCurrency()
  const budgetUnit = currencyLabel(baseCurrency, currencyMode)
  const { locating, locateCity } = useLocateCity()
  const cityInputRef = useRef<HTMLInputElement>(null)
  const yearOptions = Array.from({ length: 11 }, (_, index) => {
    const option = String(2020 + index)
    return { value: option, label: `${option}年` }
  })
  const monthOptions = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: `${index + 1}月`,
  }))

  async function handleLocatePin() {
    if (busy || locating) return
    const located = await locateCity()
    const place = bareCityName(located)
    if (!place) {
      showToast('定位失败，请检查权限或手动输入')
      return
    }
    onCityChange(place)
    requestAnimationFrame(() => focusInputEnd(cityInputRef.current, place))
  }

  return (
    <CenterModal
      open={open}
      title="编辑行程"
      onClose={onClose}
      onConfirm={onConfirm}
      confirmDisabled={busy || locating}
    >
      <div className="space-y-5 px-5 pb-2 pt-2">
        <div className="block space-y-1">
          <span className="text-xs font-light text-[#787774]">城市 / 行程名称</span>
          <div className="relative">
            <input
              ref={cityInputRef}
              className={`${CREATE_TRIP_LINE_FIELD} pr-8`}
              type="text"
              value={city}
              disabled={busy || locating}
              onChange={(event) => onCityChange(event.target.value)}
            />
            <LocateCityButton
              locating={locating}
              disabled={busy}
              onLocate={() => {
                void handleLocatePin()
              }}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="min-w-0">
            <span className="mb-1.5 block text-xs font-light text-[#787774]">年份</span>
            <WheelSelect title="选择年份" options={yearOptions} value={year} onChange={onYearChange} />
          </div>
          <div className="min-w-0">
            <span className="mb-1.5 block text-xs font-light text-[#787774]">月份</span>
            <WheelSelect
              title="选择月份"
              options={monthOptions}
              value={month}
              onChange={onMonthChange}
              infinite
            />
          </div>
        </div>
        <label className="block space-y-1">
          <span className="text-xs font-light text-[#787774]">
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
              onChange={(event) => onBudgetChange(event.target.value)}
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
