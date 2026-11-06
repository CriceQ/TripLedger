/**
 * @file 「关于拾旅」弹窗
 * @description 版本、检查更新、开源仓库、开发者与 MIT 说明；低频信息收拢于此。
 */
import { Browser } from '@capacitor/browser'
import CenterModal from '@/components/ui/CenterModal'
import { DEVELOPER_NAME, OPEN_SOURCE_URL } from '@/config/about'
import type { UpdateState } from '@/hooks/useAppUpdateFlow'

type SettingsAboutModalProps = {
  open: boolean
  onClose: () => void
  versionLabel: string
  updateBusy: boolean
  updateState: UpdateState
  onCheckUpdate: () => Promise<void>
}

async function openOpenSourceRepo() {
  try {
    await Browser.open({ url: OPEN_SOURCE_URL })
  } catch {
    window.open(OPEN_SOURCE_URL, '_blank', 'noopener,noreferrer')
  }
}

function UpdateSpinner() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5 animate-spin"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 3a9 9 0 1 1-6.364 15.364" strokeLinecap="round" />
    </svg>
  )
}

function ChevronTiny() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="h-3.5 w-3.5 shrink-0 text-[#9ca3af]"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M7.5 5 12.5 10 7.5 15" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const rowClass =
  'flex w-full items-center justify-between gap-3 py-3.5 text-left active:opacity-70'
const labelClass = 'text-sm font-light text-[#4a5568]'
const trailingClass = 'flex items-center gap-1 text-xs font-light text-[#9ca3af]'

/**
 * @description 居中关于弹窗：检查更新 / 开源 / 开发者。
 */
export default function SettingsAboutModal({
  open,
  onClose,
  versionLabel,
  updateBusy,
  updateState,
  onCheckUpdate,
}: SettingsAboutModalProps) {
  const updateTrailing =
    updateState === 'checking' ? (
      <>
        <UpdateSpinner />
        检查中
      </>
    ) : updateState === 'latest' ? (
      '已是最新'
    ) : (
      <>
        检查
        <ChevronTiny />
      </>
    )

  return (
    <CenterModal
      open={open}
      onClose={onClose}
      onConfirm={onClose}
      confirmLabel="关闭"
      showFooter
    >
      <div className="px-5 pt-5 pb-2">
        <div className="space-y-1 text-center">
          <p className="text-base font-light tracking-wide text-[#4a5568]">
            拾旅 TripLedger
          </p>
          <p className="text-[11px] font-light tabular-nums text-[#94a3b8]">
            {versionLabel}
          </p>
        </div>

        <div className="mt-5 border-t border-gray-100">
          <button
            type="button"
            className={`${rowClass} border-b border-gray-100 disabled:opacity-60`}
            disabled={updateBusy}
            onClick={() => {
              void onCheckUpdate()
            }}
          >
            <span className={labelClass}>检查更新</span>
            <span className={trailingClass}>{updateTrailing}</span>
          </button>

          <button
            type="button"
            className={`${rowClass} border-b border-gray-100`}
            onClick={() => {
              void openOpenSourceRepo()
            }}
          >
            <span className={labelClass}>开源仓库</span>
            <span className={trailingClass}>
              Gitee
              <ChevronTiny />
            </span>
          </button>

          <div className={rowClass}>
            <span className={labelClass}>开发者</span>
            <span className={trailingClass}>{DEVELOPER_NAME}</span>
          </div>
        </div>

        <p className="pt-3 pb-1 text-center text-[10px] font-light leading-relaxed text-[#94a3b8]">
          基于 MIT 协议开源 · 仅供学习与个人使用
        </p>
      </div>
    </CenterModal>
  )
}
