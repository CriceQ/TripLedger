/**
 * @file App 全量更新确认 / 下载进度弹窗
 * @description
 * 状态机：available → downloading → installing。
 * 下载/安装中 dismissible=false，防止用户关弹窗导致进度丢失感知。
 */
import { Capacitor } from '@capacitor/core'
import type { AppReleaseInfo } from '@/lib/appUpdate'
import { normalizeVersion } from '@/lib/appUpdate'
import CenterModal from '@/components/ui/CenterModal'

type UpdateModalState = 'available' | 'downloading' | 'installing'

type UpdateModalProps = {
  open: boolean
  state: UpdateModalState
  info: AppReleaseInfo | null
  /** 本机缓存已有该版本 APK 时可直接装，按钮文案变为「立即安装」 */
  cached: boolean
  /** 0–100 下载进度 */
  downloadProgress: number
  onClose: () => void
  onConfirm: () => void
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

/**
 * @description 兼容数组 releaseNotes 与旧版字符串 notes
 */
function ReleaseNotes({ notes }: { notes: string[] | string | undefined }) {
  if (!notes) return null

  if (Array.isArray(notes)) {
    const items = notes.map((item) => String(item).trim()).filter(Boolean)
    if (items.length === 0) return null
    return (
      <ul className="max-h-48 space-y-2.5 overflow-y-auto text-left">
        {items.map((item, index) => (
          <li
            key={`${index}-${item.slice(0, 24)}`}
            className="flex gap-2 text-sm font-light leading-relaxed text-[#787774]"
          >
            <span className="mt-0.5 shrink-0 text-[#4a5568]" aria-hidden="true">
              ✓
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    )
  }

  const text = String(notes).trim()
  if (!text) return null
  return (
    <p className="max-h-48 overflow-y-auto text-left text-sm font-light leading-relaxed text-[#787774] whitespace-pre-wrap">
      {text}
    </p>
  )
}

/**
 * @description 更新弹窗 UI（下载/安装逻辑在 Settings / appUpdate）
 * @param props.state 当前阶段
 * @param props.info 远端版本清单
 * @param props.cached 是否已有本地 APK 缓存
 * @param props.downloadProgress 下载百分比
 */
export default function UpdateModal({
  open,
  state,
  info,
  cached,
  downloadProgress,
  onClose,
  onConfirm,
}: UpdateModalProps) {
  const version = normalizeVersion(info?.version)
  const busy = state === 'downloading' || state === 'installing'
  const title =
    state === 'downloading' || state === 'installing'
      ? '正在更新'
      : version
        ? `发现新版本 v${version}`
        : '发现新版本'

  const confirmLabel =
    Capacitor.getPlatform() === 'ios'
      ? '前往 App Store'
      : cached
        ? '立即安装'
        : '立即更新'

  return (
    <CenterModal
      open={open}
      title={title}
      onClose={onClose}
      dismissible={!busy}
      showFooter={state === 'available'}
      onConfirm={onConfirm}
      confirmLabel={confirmLabel}
      cancelLabel="稍后再说"
    >
      <div className="space-y-4 px-5 pb-4 pt-1">
        {state === 'available' && info ? (
          <>
            {cached ? (
              <p className="text-center text-xs font-light text-[#9ca3af]">
                安装包已下载到本机，可直接安装
              </p>
            ) : null}
            <ReleaseNotes notes={info.releaseNotes ?? info.notes} />
          </>
        ) : null}

        {state === 'downloading' ? (
          <div className="space-y-2.5 pt-1">
            <p className="text-center text-sm font-light text-[#787774]">
              正在下载更新…{' '}
              <span className="tabular-nums text-[#4a5568]">{downloadProgress}%</span>
            </p>
            <div className="h-0.5 w-full overflow-hidden rounded-full bg-[#d4d4cf]/40">
              <div
                className="h-full rounded-full bg-[#4a5568] transition-all duration-300 ease-out"
                style={{ width: `${downloadProgress}%` }}
              />
            </div>
          </div>
        ) : null}

        {state === 'installing' ? (
          <div className="flex min-h-12 items-center justify-center gap-2 text-sm font-light text-[#787774]">
            <UpdateSpinner />
            <span>正在打开系统安装界面…</span>
          </div>
        ) : null}
      </div>
    </CenterModal>
  )
}
