/**
 * @file DatePicker 触发表单控件
 * @description line / block 两种触发条；原样迁自 DatePicker 主文件。
 */

type Props = {
  isBlock: boolean
  open: boolean
  panelId: string
  displayText: string
  hasValue: boolean
  onToggle: () => void
}

/** @description 日期字段触发按钮 + 右侧日历图标 */
export default function DatePickerTrigger({
  isBlock,
  open,
  panelId,
  displayText,
  hasValue,
  onToggle,
}: Props) {
  return (
    <>
      <button
        type="button"
        className={
          isBlock
            ? `flex min-h-11 w-full min-w-0 items-center gap-1.5 bg-transparent px-3 py-2.5 text-left text-sm font-light focus:outline-none active:opacity-70 ${
                hasValue ? 'text-ink-body' : 'text-mute-warm-soft'
              }`
            : `flex h-8 w-full min-w-0 items-center border-b bg-transparent px-0 py-1 pr-6 text-left text-sm font-light transition-colors duration-500 ease-in-out focus:outline-none ${
                open ? 'border-ink-soft' : 'border-hairline/40 focus:border-b-ink-soft'
              } ${hasValue ? 'text-ink-body' : 'text-mute-warm-soft'}`
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      >
        {isBlock ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 shrink-0 text-mute"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <rect x="4" y="5" width="16" height="14" rx="1.5" />
            <path d="M8 3.5v3M16 3.5v3M4 10h16" strokeLinecap="round" />
          </svg>
        ) : null}
        <span className="min-w-0 truncate">{displayText}</span>
      </button>
      {isBlock ? null : (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-mute-soft"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <rect x="4" y="5" width="16" height="14" rx="1.5" />
          <path d="M8 3.5v3M16 3.5v3M4 10h16" strokeLinecap="round" />
        </svg>
      )}
    </>
  )
}
