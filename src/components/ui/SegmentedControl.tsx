/**
 * @file 极简分段选择器
 * @description 白底灰字；选中项浅灰圆角背景。用于账本类型 / 收支切换等。
 */
type Option<T extends string> = {
  value: T
  label: string
}

type SegmentedControlProps<T extends string> = {
  options: readonly Option<T>[]
  value: T
  onChange: (value: T) => void
  /** 无障碍名称 */
  ariaLabel?: string
  disabled?: boolean
}

/** @description 等高胶囊分段；选项 2～4 个为宜 */
export default function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex w-full gap-1 rounded-xl bg-[#f1f5f9] p-1"
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={selected}
            disabled={disabled}
            className={`min-h-9 flex-1 rounded-lg px-2 text-sm font-light transition-colors active:opacity-80 disabled:opacity-50 ${
              selected
                ? 'bg-white text-[#475569] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'bg-transparent text-[#94a3b8]'
            }`}
            onClick={() => {
              if (option.value === value) return
              onChange(option.value)
            }}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
