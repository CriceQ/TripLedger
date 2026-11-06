/**
 * @file App 根层弹窗：会话失效、版本握手失败
 */
import CenterModal from '@/components/ui/CenterModal'
import ServerVersionMismatchModal from '@/components/business/system/ServerVersionMismatchModal'
import type { ServerVersionStatus } from '@/lib/serverVersion'

type Props = {
  sessionExpiredOpen: boolean
  onDismissSessionExpired: () => void
  versionBlocked: boolean
  versionStatus: ServerVersionStatus | null
  clientVersion: string
  serverVersion: string
  versionBusy: boolean
  onVersionPrimary: () => void
}

/**
 * @description 根层阻塞类弹窗，避免 App.tsx 堆叠 UI
 */
export default function AppOverlays({
  sessionExpiredOpen,
  onDismissSessionExpired,
  versionBlocked,
  versionStatus,
  clientVersion,
  serverVersion,
  versionBusy,
  onVersionPrimary,
}: Props) {
  const mismatchKind =
    versionStatus === 'client_older' ||
    versionStatus === 'client_newer' ||
    versionStatus === 'unavailable'
      ? versionStatus
      : null

  return (
    <>
      <CenterModal
        open={sessionExpiredOpen}
        title="登录已失效"
        onClose={onDismissSessionExpired}
        showFooter={false}
      >
        <div className="space-y-5 px-5 pb-5 pt-2 text-center">
          <p className="text-sm font-light leading-relaxed text-[#9ca3af]">
            登录状态已过期，请重新登录后再继续
          </p>
          <button
            type="button"
            className="min-h-11 w-full rounded-xl border border-[#d4d4cf]/80 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
            onClick={onDismissSessionExpired}
          >
            去登录
          </button>
        </div>
      </CenterModal>

      {versionBlocked && mismatchKind ? (
        <ServerVersionMismatchModal
          open
          kind={mismatchKind}
          clientVersion={clientVersion}
          serverVersion={serverVersion}
          busy={versionBusy}
          onPrimary={onVersionPrimary}
        />
      ) : null}
    </>
  )
}
