/**
 * @file 输入框旁极简定位按钮
 * @description 浅灰线描 MapPin；定位中切旋转 Loading，点击不抢输入框焦点。
 */
type LocateCityButtonProps = {
  locating: boolean
  disabled?: boolean
  onLocate: () => void
}

/** @description 城市输入框右侧定位图标按钮。 */
export default function LocateCityButton({
  locating,
  disabled = false,
  onLocate,
}: LocateCityButtonProps) {
  return (
    <button
      type="button"
      aria-label={locating ? '定位中' : '获取当前城市'}
      disabled={disabled || locating}
      className="absolute bottom-1.5 right-0 flex h-7 w-7 items-center justify-center text-[#94a3b8] transition-opacity active:opacity-70 disabled:opacity-40"
      onMouseDown={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onLocate()
      }}
    >
      {locating ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4 animate-spin"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <circle cx="12" cy="12" r="9" className="opacity-25" />
          <path d="M21 12a9 9 0 0 0-9-9" strokeLinecap="round" />
        </svg>
      ) : (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10Z" />
          <circle cx="12" cy="11" r="2.25" />
        </svg>
      )}
    </button>
  )
}
