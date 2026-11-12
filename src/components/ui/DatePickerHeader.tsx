/**
 * @file 日期选择弹层 · 年月导航头
 * @description 左右切月 + 中间「YYYY年MM月」触发滚轮；样式原样迁自 DatePicker。
 */

type Props = {
  headerLabel: string
  monthPickerOpen: boolean
  onPrevMonth: () => void
  onNextMonth: () => void
  onToggleMonthPicker: () => void
}

/** @description 日历顶部年月条 */
export default function DatePickerHeader({
  headerLabel,
  monthPickerOpen,
  onPrevMonth,
  onNextMonth,
  onToggleMonthPicker,
}: Props) {
  return (
    <div className="flex items-center justify-between gap-1">
      <button
        type="button"
        className="flex min-h-11 min-w-11 items-center justify-center rounded-full p-2 text-mute-soft transition-colors hover:bg-black/5 active:bg-black/10 disabled:opacity-30"
        aria-label="上个月"
        disabled={monthPickerOpen}
        onClick={onPrevMonth}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path d="M14 7l-5 5 5 5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        className="inline-flex max-w-[12rem] items-center gap-1 rounded-full bg-[#f3f4f6] px-3 py-1.5 text-sm font-light text-ink transition-colors active:bg-[#e8eaed]"
        aria-label="选择年月"
        aria-expanded={monthPickerOpen}
        onClick={onToggleMonthPicker}
      >
        <span className="truncate">{headerLabel}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={`h-3.5 w-3.5 shrink-0 text-mute-soft transition-transform duration-200 ${
            monthPickerOpen ? 'rotate-180' : ''
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        className="flex min-h-11 min-w-11 items-center justify-center rounded-full p-2 text-mute-soft transition-colors hover:bg-black/5 active:bg-black/10 disabled:opacity-30"
        aria-label="下个月"
        disabled={monthPickerOpen}
        onClick={onNextMonth}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path d="M10 7l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  )
}
