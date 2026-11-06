import CenterModal from '@/components/ui/CenterModal'
import WheelSelect from '@/components/ui/WheelSelect'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency } from '@/hooks/useFx'
import { currencyLabel } from '@/utils/currencyDisplay'

const lineField =
  'w-full min-w-0 border-b border-[#d4d4cf]/80 bg-transparent px-0 py-1.5 font-light text-[#4a5568] focus:outline-none focus:border-b-gray-400'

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

/** 编辑行程：城市、年月、基准币预算（无汇率）。 */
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
  const yearOptions = Array.from({ length: 11 }, (_, index) => {
    const option = String(2020 + index)
    return { value: option, label: `${option}年` }
  })
  const monthOptions = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: `${index + 1}月`,
  }))

  return (
    <CenterModal
      open={open}
      title="编辑行程"
      onClose={onClose}
      onConfirm={onConfirm}
      confirmDisabled={busy}
    >
      <div className="space-y-5 px-5 pb-2 pt-2">
        <label className="block space-y-1">
          <span className="text-xs font-light text-[#787774]">城市</span>
          <input
            className={lineField}
            type="text"
            value={city}
            onChange={(event) => onCityChange(event.target.value)}
          />
        </label>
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
              className={`${lineField} pr-12`}
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              placeholder="按基准币种填写"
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
