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
  /** 顶栏内联小尺寸（非通栏） */
  compact?: boolean
}

/** @description 等高胶囊分段；选项 2～4 个为宜 */
export default function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  compact = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={
        compact
          ? 'inline-flex w-auto gap-0.5 rounded-full bg-line-soft p-0.5'
          : 'flex w-full gap-1 rounded-xl bg-line-soft p-1'
      }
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
            className={`rounded-full transition-[transform,colors,opacity] active:scale-95 active:opacity-80 disabled:opacity-50 ${
              compact
                ? 'min-h-7 flex-none px-1.5 text-[10px] font-medium'
                : 'min-h-9 flex-1 rounded-lg px-2 text-sm font-light'
            } ${
              selected
                ? 'bg-white text-ink-deep shadow-paper-sm'
                : 'bg-transparent text-mute'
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
