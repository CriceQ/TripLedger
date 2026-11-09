/**
 * @file App 根层弹窗：会话失效、版本硬拦截、柔和更新横幅
 */
import CenterModal from '@/components/ui/CenterModal'
import AppUpdateBanner from '@/components/business/system/AppUpdateBanner'
import ServerVersionBlockScreen from '@/components/business/system/ServerVersionBlockScreen'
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
  softBannerOpen: boolean
  softBannerVersion: string
  softBannerBusy: boolean
  onSoftUpdate: () => void
  onSoftDismiss: () => void
}

/**
 * @description 根层阻塞类 UI，避免 App.tsx 堆叠结构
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
  softBannerOpen,
  softBannerVersion,
  softBannerBusy,
  onSoftUpdate,
  onSoftDismiss,
}: Props) {
  const blockKind =
    versionStatus === 'client_older' || versionStatus === 'client_newer'
      ? versionStatus
      : null

  return (
    <>
      <CenterModal
        open={sessionExpiredOpen}
        title="登录已失效"
        onClose={onDismissSessionExpired}
        showFooter={false}
        dismissible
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

      {versionBlocked && blockKind ? (
        <ServerVersionBlockScreen
          open
          kind={blockKind}
          clientVersion={clientVersion}
          serverVersion={serverVersion}
          busy={versionBusy}
          onPrimary={onVersionPrimary}
        />
      ) : null}

      <AppUpdateBanner
        open={softBannerOpen && !versionBlocked}
        versionLabel={softBannerVersion}
        busy={softBannerBusy}
        onUpdate={() => {
          void onSoftUpdate()
        }}
        onDismiss={onSoftDismiss}
      />
    </>
  )
}
