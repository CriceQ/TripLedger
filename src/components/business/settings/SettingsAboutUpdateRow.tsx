/**
 * @file 设置页「检查更新」行
 * @description 展示当前版本或检查中状态。点击后的检查/下载由 useAppUpdateFlow 负责。
 */
import type { UpdateState } from '@/hooks/useAppUpdateFlow'

type SettingsAboutUpdateRowProps = {
  updateBusy: boolean
  updateState: UpdateState
  versionLabel: string
  checkForUpdate: () => Promise<void>
}

function UpdateSpinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`animate-spin ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 3a9 9 0 1 1-6.364 15.364" strokeLinecap="round" />
    </svg>
  )
}

/** Lucide RefreshCw 线描，与偏好卡图标统一 */
function RefreshCwIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </svg>
  )
}

function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="h-4 w-4 shrink-0 text-[#9ca3af]"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M7.5 5 12.5 10 7.5 15" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * @description 关于/检查更新行：检查中转圈，已是最新或展示版本号。
 */
export default function SettingsAboutUpdateRow({
  updateBusy,
  updateState,
  versionLabel,
  checkForUpdate,
}: SettingsAboutUpdateRowProps) {
  return (
    <button
      type="button"
      className="flex w-full items-center gap-3 py-4 text-left disabled:opacity-60"
      disabled={updateBusy}
      onClick={() => {
        void checkForUpdate()
      }}
    >
      <span className="flex h-5 w-5 shrink-0 items-center justify-center text-[#7a8a9e]">
        <RefreshCwIcon />
      </span>
      <span className="min-w-0 flex-1 text-sm font-light text-[#4a5568]">检查更新</span>
      <span className="flex items-center gap-1 text-xs font-light text-[#9ca3af]">
        {updateState === 'checking' ? (
          <>
            <UpdateSpinner className="h-3.5 w-3.5" />
            检查中
          </>
        ) : updateState === 'latest' ? (
          '已是最新'
        ) : (
          versionLabel
        )}
        <ChevronIcon />
      </span>
    </button>
  )
}
