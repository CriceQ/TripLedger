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

/**
 * @description 检查更新旁的细线旋转指示。aria-hidden，避免读屏把装饰图标念出来。
 */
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

/** 行尾箭头，仅装饰。 */
function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="h-4 w-4 text-[#9ca3af]"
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
      className="flex min-h-11 w-full items-center justify-between gap-3 text-left disabled:opacity-60"
      disabled={updateBusy}
      onClick={() => {
        void checkForUpdate()
      }}
    >
      <span className="text-sm font-light text-[#4a5568]">检查更新</span>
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
