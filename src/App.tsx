/**
 * @file App.tsx
 * @description 应用根组件：会话门闸 + 产品版本握手。主界面见 AppMain。
 */
import { useEffect } from 'react'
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
import {
  clearInviteCodeFromUrl,
  readInviteCodeFromLocation,
  savePendingInviteCode,
} from '@/utils/inviteLink'

/**
 * 根组件：auth / 版本握手通过后才进登录或主界面。
 */
function App() {
  const auth = useAppAuthSession()
  const versionGate = useServerVersionGate()

  useEffect(() => {
    if (!auth.authReady || auth.authed) return
    const code = readInviteCodeFromLocation()
    if (!code) return
    savePendingInviteCode(code)
    clearInviteCodeFromUrl()
  }, [auth.authReady, auth.authed])

  const bootWaiting = !auth.authReady || versionGate.phase === 'checking'
  const versionBlocked = versionGate.phase === 'blocked'
  const canEnterApp = auth.authReady && versionGate.phase === 'ok'

  return (
    <>
      <DevEnvWatermark />
      <ToastHost />
      <NativeExportHost />
      <SelectionCopyMenu />
      {bootWaiting ? (
        <div className="mx-auto flex h-[100dvh] max-w-lg items-center justify-center bg-[#f5f5f4] text-sm font-light text-[#9b9a97]">
          加载中…
        </div>
      ) : versionBlocked ? (
        <Login onAuthed={auth.enterAuthedWithFade} />
      ) : canEnterApp ? (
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
      ) : (
        <div className="mx-auto h-[100dvh] max-w-lg bg-[#f5f5f4]" />
      )}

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
      />
    </>
  )
}

export default App
