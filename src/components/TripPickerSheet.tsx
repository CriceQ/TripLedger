import CenterModal from './CenterModal'

type TripPickerSheetProps = {
  open: boolean
  trips: readonly string[]
  value?: string
  onClose: () => void
  onSelect: (name: string) => void
  onCreate?: () => void
}

function tripCity(name: string) {
  return (
    name
      .replace(/(\d{4}年\d{1,2}月)$/, '')
      .replace(/\|+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || name
  )
}

function tripPeriod(name: string) {
  const match = /(\d{4}年\d{1,2}月)$/.exec(name.trim())
  return match?.[1] ?? ''
}

export default function TripPickerSheet({
  open,
  trips,
  value = '',
  onClose,
  onSelect,
  onCreate,
}: TripPickerSheetProps) {
  return (
    <CenterModal open={open} title="选择行程" onClose={onClose} showFooter={false}>
      <div className="flex max-h-[55vh] flex-col">
        {onCreate ? (
          <div className="px-5 pb-3">
            <button
              type="button"
              className="min-h-11 w-full rounded-xl border border-[#4a5568]/25 bg-[#4a5568]/10 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
              onClick={onCreate}
            >
              + 新建行程
            </button>
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {trips.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm font-light text-[#787774]">还没有行程</p>
          ) : (
            <ul className="space-y-0.5">
              {trips.map((name) => {
                const selected = name === value
                const period = tripPeriod(name)
                return (
                  <li key={name}>
                    <button
                      type="button"
                      className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-4 text-left ${
                        selected ? 'bg-[#4a5568]/10' : 'hover:bg-[#faf6f0]'
                      }`}
                      onClick={() => onSelect(name)}
                    >
                      <span
                        className={`min-w-0 truncate text-base font-light ${
                          selected ? 'text-[#37352f]' : 'text-[#787774]'
                        }`}
                      >
                        {tripCity(name)}
                      </span>
                      {period ? (
                        <span className="shrink-0 text-xs font-light text-[#9ca3af]">{period}</span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-[#d4d4cf]/60">
          <button
            type="button"
            className="min-h-11 w-full text-base font-light text-[#787774]"
            onClick={onClose}
          >
            取消
          </button>
        </div>
      </div>
    </CenterModal>
  )
}
