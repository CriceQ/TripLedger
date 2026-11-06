/**
 * @file 同城多行程年月选择弹窗
 */
import CenterModal from '@/components/ui/CenterModal'

type TripCityPickModalProps = {
  city: string | null
  trips: readonly string[]
  value: string | null
  pickLabel: (tripName: string, siblings: readonly string[]) => string
  onClose: () => void
  onSelect: (name: string) => void
}

/** @description 同城多条行程时选择具体年月。 */
export default function TripCityPickModal({
  city,
  trips,
  value,
  pickLabel,
  onClose,
  onSelect,
}: TripCityPickModalProps) {
  return (
    <CenterModal
      open={Boolean(city)}
      title="选择本次记账的行程"
      onClose={onClose}
      showFooter={false}
    >
      <div className="px-2 pb-3 pt-1">
        {city ? (
          <div className="mb-3 flex justify-center px-3">
            <span className="rounded-full bg-[#e8eef5] px-4 py-1.5 text-xl font-semibold tracking-wide text-[#1e293b]">
              {city}
            </span>
          </div>
        ) : null}
        <ul className="divide-y divide-gray-100">
          {trips.map((name) => {
            const selected = name === value
            const label = pickLabel(name, trips)
            return (
              <li key={name}>
                <button
                  type="button"
                  className={`flex w-full items-center justify-between gap-3 px-3 py-3 text-left text-sm text-[#1e293b] active:bg-gray-50 ${
                    selected ? 'bg-[#4a5568]/5 font-medium' : 'font-light'
                  }`}
                  onClick={() => onSelect(name)}
                >
                  <span className="truncate">{label}</span>
                  {selected ? (
                    <span className="shrink-0 text-xs font-light text-[#94a3b8]">当前</span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </CenterModal>
  )
}
