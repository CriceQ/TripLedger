/**
 * @file App.tsx
 * @description 应用根组件与登录门闸。主界面逻辑见 AppMain / useSpaceSession。
 *
 * - 登录门闸：向 PocketBase 刷新会话，且邮箱已验证后才进入主界面，否则进登录页。
 * - 返回键等主界面行为由 AppMain → useAppNavigation 处理。
 */
import { useCallback, useEffect, useState } from 'react'
import {
  needsForcedServerConfig,
  pb,
} from '@/api/pocketbase'
import CenterModal from '@/components/ui/CenterModal'
import DevEnvWatermark from '@/components/layout/DevEnvWatermark'
import AppMain from '@/components/layout/AppMain'
import Login from '@/pages/Login'
import { SelectionCopyMenu } from '@/components/ui/SelectionCopyMenu'
import { ToastHost } from '@/components/ui/Toast'
import {
  clearInviteCodeFromUrl,
  readInviteCodeFromLocation,
  savePendingInviteCode,
} from '@/utils/inviteLink'

/**
 * 根组件，也是登录门闸：authReady 之前只显示加载；已验证会话进 AppMain，否则进 Login。
 */
function App() {
  const [authReady, setAuthReady] = useState(false)
  const [authed, setAuthed] = useState(false)
  const [sessionExpiredOpen, setSessionExpiredOpen] = useState(false)

  /**
   * 业务请求发现会话失效时调用：清掉本地登录态，回到登录页，并弹出说明。
   */
  const handleSessionExpired = useCallback(() => {
    pb.authStore.clear()
    setAuthed(false)
    setSessionExpiredOpen(true)
  }, [])

  /** 只关闭「登录已失效」弹窗。真正的重新登录由 Login 完成。 */
  const dismissSessionExpired = useCallback(() => {
    setSessionExpiredOpen(false)
  }, [])

  // 依赖 []：根组件只水合一次会话，并监听 PocketBase 客户端被替换（用户改了服务器地址）。
  // unsub 先做成空函数，bind 之前如果 cleanup 也能安全调用。
  useEffect(() => {
    let cancelled = false
    let unsub = () => {}

    async function hydrateAuth() {
      // 开源构建必须先配置自己的 PocketBase。这里清掉本地会话，避免沿用演示或别人的服务器登录态。
      if (needsForcedServerConfig()) {
        pb.authStore.clear()
        if (!cancelled) {
          setAuthed(false)
          setAuthReady(true)
        }
        return
      }

      // 本地 JWT 看起来还没过期，服务端仍可能已作废，所以进主界面前要向 users 再刷新一次。
      const hadSession = pb.authStore.isValid && Boolean(pb.authStore.record?.id)
      if (pb.authStore.isValid) {
        try {
          await pb.collection('users').authRefresh()
        } catch {
          // 刷新失败说明本地 JWT 已不能用，清掉它。进页前确实有过会话才弹窗，避免从未登录也弹「已失效」。
          pb.authStore.clear()
          if (!cancelled && hadSession) {
            setSessionExpiredOpen(true)
          }
        }
      }
      // 未验证邮箱不算登录成功。清掉半成品会话，门闸才会停在登录页，而不是进主界面后处处 403。
      if (pb.authStore.isValid && !pb.authStore.record?.verified) {
        pb.authStore.clear()
      }
      if (!cancelled) {
        // verified 缺失按未登录。cancelled 时不再 setState，避免写到已卸载的根组件。
        setAuthed(pb.authStore.isValid && Boolean(pb.authStore.record?.verified))
        setAuthReady(true)
      }
    }

    function bindAuthStore() {
      unsub()
      unsub = pb.authStore.onChange(() => {
        const ok = pb.authStore.isValid && Boolean(pb.authStore.record?.verified)
        // 登录过程中若变成「有效但未验证」，立刻清掉，避免这里把 authed 设为 true 闪进主界面。
        if (pb.authStore.isValid && !pb.authStore.record?.verified) {
          pb.authStore.clear()
        }
        setAuthed(ok)
      })
    }

    bindAuthStore()
    void hydrateAuth()

    // 设置页换了 PocketBase 地址会派发该事件。旧的 onChange 绑在旧客户端上，必须重绑并再水合。
    function onClientChanged() {
      bindAuthStore()
      void hydrateAuth()
    }
    window.addEventListener('shilv-pb-client-changed', onClientChanged)

    return () => {
      // 卸载后丢掉在途的 authRefresh 结果，并解除会话监听和客户端切换监听。
      cancelled = true
      unsub()
      window.removeEventListener('shilv-pb-client-changed', onClientChanged)
    }
  }, [])

  // 未登录时点开邀请链接：先把码存到本地，登录成功后再由 AppMain 弹出确认加入
  useEffect(() => {
    if (!authReady || authed) return
    const code = readInviteCodeFromLocation()
    if (!code) return
    savePendingInviteCode(code)
    clearInviteCodeFromUrl()
  }, [authReady, authed])

  return (
    <>
      <DevEnvWatermark />
      <ToastHost />
      <SelectionCopyMenu />
      {!authReady ? (
        <div className="mx-auto flex h-[100dvh] max-w-lg items-center justify-center bg-[#f5f5f4] text-sm font-light text-[#9b9a97]">
          加载中…
        </div>
      ) : authed ? (
        <AppMain
          onSessionExpired={handleSessionExpired}
          onLogout={() => {
            pb.authStore.clear()
            setAuthed(false)
          }}
        />
      ) : (
        <Login
          onAuthed={() => {
            // 只有会话有效且邮箱已验证才进主界面。Login 回调时若仍未验证，保持停在登录页。
            if (pb.authStore.isValid && pb.authStore.record?.verified) {
              setAuthed(true)
            }
          }}
        />
      )}

      <CenterModal
        open={sessionExpiredOpen}
        title="登录已失效"
        onClose={dismissSessionExpired}
        showFooter={false}
      >
        <div className="space-y-5 px-5 pb-5 pt-2 text-center">
          <p className="text-sm font-light leading-relaxed text-[#9ca3af]">
            登录状态已过期，请重新登录后再继续
          </p>
          <button
            type="button"
            className="min-h-11 w-full rounded-xl border border-[#d4d4cf]/80 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
            onClick={dismissSessionExpired}
          >
            去登录
          </button>
        </div>
      </CenterModal>
    </>
  )
}

export default App
