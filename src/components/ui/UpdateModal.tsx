/**
 * @file App 全量更新确认弹窗
 * @description
 * Android：引导用户交给系统下载管理器；iOS：前往 App Store。
 * 应用内下载进度 UI 已移除（切后台会断流误判）。
 */
import { Capacitor } from '@capacitor/core'
import type { AppReleaseInfo } from '@/lib/appUpdate'
import { normalizeVersion } from '@/lib/appUpdate'
import CenterModal from '@/components/ui/CenterModal'

type UpdateModalState = 'available' | 'checking' | 'idle' | 'latest'

type UpdateModalProps = {
  open: boolean
  state: UpdateModalState
  info: AppReleaseInfo | null
  /** @deprecated 系统下载后不再使用 */
  cached?: boolean
  /** @deprecated 系统下载后不再使用 */
  downloadProgress?: number
  onClose: () => void
  onConfirm: () => void
}

const releaseNotesBox =
  'max-h-60 space-y-3 overflow-y-auto text-left text-sm font-light leading-relaxed text-[#4a5568] scrollbar-hide'

/**
 * @description 兼容数组 / 多段换行 / 旧版字符串 notes；长文可滚动。
 */
function ReleaseNotes({ notes }: { notes: string[] | string | undefined }) {
  if (!notes) return null

  if (Array.isArray(notes)) {
    const items = notes.map((item) => String(item).trim()).filter(Boolean)
    if (items.length === 0) return null
    return (
      <div className={releaseNotesBox}>
        {items.map((item, index) => (
          <p
            key={`${index}-${item.slice(0, 24)}`}
            className="whitespace-pre-wrap"
          >
            {item}
          </p>
        ))}
      </div>
    )
  }

  const text = String(notes).trim()
  if (!text) return null
  return (
    <div className={releaseNotesBox}>
      <p className="whitespace-pre-wrap">{text}</p>
    </div>
  )
}

/**
 * @description 更新弹窗 UI（实际下载交给系统下载管理器）
 */
export default function UpdateModal({
  open,
  state,
  info,
  onClose,
  onConfirm,
}: UpdateModalProps) {
  const version = normalizeVersion(info?.version)
  const title = version ? `发现新版本 v${version}` : '发现新版本'

  const confirmLabel =
    Capacitor.getPlatform() === 'ios' ? '前往 App Store' : '去系统下载'

  return (
    <CenterModal
      open={open}
      title={title}
      onClose={onClose}
      dismissible
      showFooter={state === 'available'}
      onConfirm={onConfirm}
      confirmLabel={confirmLabel}
      cancelLabel="稍后再说"
    >
      <div className="space-y-4 px-5 pb-4 pt-1">
        {state === 'available' && info ? (
          <>
            {Capacitor.getPlatform() === 'android' ? (
              <p className="text-center text-xs font-light leading-relaxed text-[#9ca3af]">
                将使用系统下载管理器下载安装包，切到后台也不会中断；下载完成后在通知栏点击即可安装。
              </p>
            ) : null}
            <ReleaseNotes notes={info.releaseNotes ?? info.notes} />
          </>
        ) : null}
      </div>
    </CenterModal>
  )
}
