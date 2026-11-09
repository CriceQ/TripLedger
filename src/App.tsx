/**
 * @file App.tsx
 * @description
 * 应用根组件：启动最早期做产品版本硬门闸（与登录解耦），
 * 通过后再进登录/主界面；主界面再延迟做柔和更新横幅。
 */
import { useEffect, type ReactNode } from 'react'
import DevEnvWatermark from '@/components/layout/DevEnvWatermark'
import AppMain from '@/components/layout/AppMain'
import AppOverlays from '@/components/layout/AppOverlays'
import Onboarding from '@/components/business/onboarding/Onboarding'
import Login from '@/pages/Login'
import { SelectionCopyMenu } from '@/components/ui/SelectionCopyMenu'
import { NativeExportHost } from '@/components/ui/NativeExportSheet'
import { ToastHost } from '@/components/ui/Toast'
import { useAppAuthSession } from '@/hooks/useAppAuthSession'
import { useServerVersionGate } from '@/hooks/useServerVersionGate'
import { useSoftUpdateBanner } from '@/hooks/useSoftUpdateBanner'
import {
  clearInviteCodeFromUrl,
  readInviteCodeFromLocation,
  savePendingInviteCode,
} from '@/utils/inviteLink'

/**
 * 根组件：版本硬校验 → 会话 → 登录/主界面；软更新仅主界面横幅。
 */
function App() {
  const auth = useAppAuthSession()
  const versionGate = useServerVersionGate()

  // 启动期硬门闸与 auth 并行；断网 unavailable 在门闸内已放行，不挡登录/离线
  const versionChecking = versionGate.phase === 'checking'
  const versionBlocked = versionGate.phase === 'blocked'
  const versionOk = versionGate.phase === 'ok'
  const canEnterApp = versionOk && auth.authReady
  const onMainUi =
    canEnterApp && auth.authed && !auth.needsOnboarding && !versionBlocked

  const softBanner = useSoftUpdateBanner({ enabled: onMainUi })

  useEffect(() => {
    if (!auth.authReady || auth.authed) return
    const code = readInviteCodeFromLocation()
    if (!code) return
    savePendingInviteCode(code)
    clearInviteCodeFromUrl()
  }, [auth.authReady, auth.authed])

  let body: ReactNode
  if (versionBlocked) {
    // 一旦确认版本不匹配，立刻全屏拦截，不再等 auth、不挂登录页
    body = <div className="mx-auto h-[100dvh] max-w-lg bg-[#f5f5f4]" />
  } else if (versionChecking || !auth.authReady) {
    body = (
      <div className="mx-auto flex h-[100dvh] max-w-lg items-center justify-center bg-[#f5f5f4] text-sm font-light text-[#9b9a97]">
        加载中…
      </div>
    )
  } else if (canEnterApp) {
    body = (
      <div
        className={`transition-opacity duration-500 ease-out ${
          auth.gateOpaque ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {auth.authed ? (
          auth.needsOnboarding ? (
            <Onboarding onComplete={auth.finishOnboarding} />
          ) : (
            <AppMain
              onSessionExpired={auth.handleSessionExpired}
              onLogout={auth.logoutToLogin}
            />
          )
        ) : (
          <Login onAuthed={auth.enterAuthedWithFade} />
        )}
      </div>
    )
  } else {
    body = <div className="mx-auto h-[100dvh] max-w-lg bg-[#f5f5f4]" />
  }

  return (
    <>
      <DevEnvWatermark />
      <ToastHost />
      <NativeExportHost />
      <SelectionCopyMenu />
      {body}

      <AppOverlays
        sessionExpiredOpen={auth.sessionExpiredOpen}
        onDismissSessionExpired={auth.dismissSessionExpired}
        versionBlocked={versionBlocked}
        versionStatus={versionGate.status}
        clientVersion={versionGate.clientVersion}
        serverVersion={versionGate.serverVersion}
        versionBusy={versionGate.busy}
        onVersionPrimary={() => {
          void versionGate.onPrimaryAction()
        }}
        softBannerOpen={softBanner.visible}
        softBannerVersion={softBanner.versionLabel}
        softBannerBusy={softBanner.busy}
        onSoftUpdate={() => {
          void softBanner.onUpdate()
        }}
        onSoftDismiss={softBanner.dismiss}
      />
    </>
  )
}

export default App
