/**
 * @file App.tsx
 * @description 应用根组件与登录门闸。主界面逻辑见 AppMain / useSpaceSession。
 *
 * - 登录门闸：向 PocketBase 刷新会话，且邮箱已验证后才进入主界面，否则进登录页。
 * - 表单登录成功经淡出 → 切换 → 淡入，避免硬切闪现。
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
import Onboarding from '@/components/business/onboarding/Onboarding'
import Login from '@/pages/Login'
import { SelectionCopyMenu } from '@/components/ui/SelectionCopyMenu'
import { ToastHost } from '@/components/ui/Toast'
import { hasSeenOnboarding } from '@/lib/onboardingStorage'
import {
  clearInviteCodeFromUrl,
  readInviteCodeFromLocation,
  savePendingInviteCode,
} from '@/utils/inviteLink'

const GATE_FADE_MS = 420

function isVerifiedSession(): boolean {
  return pb.authStore.isValid && Boolean(pb.authStore.record?.verified)
}

/**
 * 根组件，也是登录门闸：authReady 之前只显示加载；已验证会话进 AppMain，否则进 Login。
 */
function App() {
  const [authReady, setAuthReady] = useState(false)
  const [authed, setAuthed] = useState(false)
  /** 已登录但尚未看过新手引导时先出 Onboarding */
  const [needsOnboarding, setNeedsOnboarding] = useState(false)
  /** 根层透明度：登录成功切换前后先淡出再淡入 */
  const [gateOpaque, setGateOpaque] = useState(true)
  const [sessionExpiredOpen, setSessionExpiredOpen] = useState(false)

  /**
   * 业务请求发现会话失效时调用：清掉本地登录态，回到登录页，并弹出说明。
   */
  const handleSessionExpired = useCallback(() => {
    pb.authStore.clear()
    setGateOpaque(true)
    setNeedsOnboarding(false)
    setAuthed(false)
    setSessionExpiredOpen(true)
  }, [])

  /** 只关闭「登录已失效」弹窗。真正的重新登录由 Login 完成。 */
  const dismissSessionExpired = useCallback(() => {
    setSessionExpiredOpen(false)
  }, [])

  /**
   * 登录页验证通过后调用：先淡出登录页，再进入主界面（或新手引导）并淡入。
   * 不在 authStore.onChange 里直接 setAuthed(true)，否则会跳过过渡。
   */
  const enterAuthedWithFade = useCallback(() => {
    if (!isVerifiedSession()) return
    setGateOpaque(false)
    window.setTimeout(() => {
      const showGuide = !hasSeenOnboarding()
      setNeedsOnboarding(showGuide)
      setAuthed(true)
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setGateOpaque(true)
        })
      })
    }, GATE_FADE_MS)
  }, [])

  /** 引导结束：已写入 localStorage；门闸淡出后换主界面再淡入 */
  const finishOnboarding = useCallback(() => {
    setGateOpaque(false)
    window.setTimeout(() => {
      setNeedsOnboarding(false)
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setGateOpaque(true)
        })
      })
    }, GATE_FADE_MS)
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
        // 冷启动：有会话则进主界面或引导；不做门闸淡入（避免启动闪一下透明）。
        const ok = isVerifiedSession()
        setAuthed(ok)
        setNeedsOnboarding(ok && !hasSeenOnboarding())
        setGateOpaque(true)
        setAuthReady(true)
      }
    }

    function bindAuthStore() {
      unsub()
      unsub = pb.authStore.onChange(() => {
        // 登录过程中若变成「有效但未验证」，立刻清掉，避免门闸误判。
        if (pb.authStore.isValid && !pb.authStore.record?.verified) {
          pb.authStore.clear()
          return
        }
        // 只降级：会话失效时退回登录页。升级进主界面由 hydrateAuth / enterAuthedWithFade 负责，
        // 否则 authWithPassword 会经 onChange 瞬间 setAuthed(true)，跳过淡入淡出。
        if (!isVerifiedSession()) {
          setNeedsOnboarding(false)
          setAuthed(false)
          setGateOpaque(true)
        }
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
      ) : (
        <div
          className={`transition-opacity duration-500 ease-out ${
            gateOpaque ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {authed ? (
            needsOnboarding ? (
              <Onboarding onComplete={finishOnboarding} />
            ) : (
              <AppMain
                onSessionExpired={handleSessionExpired}
                onLogout={() => {
                  pb.authStore.clear()
                  setGateOpaque(true)
                  setNeedsOnboarding(false)
                  setAuthed(false)
                }}
              />
            )
          ) : (
            <Login onAuthed={enterAuthedWithFade} />
          )}
        </div>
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
