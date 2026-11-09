/**
 * @file 待验证凭据与重发冷却
 * @description
 * 未验证账号的邮箱和密码写入 sessionStorage，刷新后仍停在 pending，关标签即失效。
 * 重发验证邮件有固定冷却，避免连续打 PocketBase requestVerification。
 * pending 期间轮询登录，仅当 record.verified 为真才清探测并回登录表单。
 */
import { useEffect, useState } from 'react'
import { pb } from '@/api/pocketbase'
import { showToast } from '@/components/ui/Toast'
import { normalizeAuthEmail } from '@/utils/authErrors'

/** sessionStorage 键：待验证的邮箱与密码，刷新后仍停在 pending，关标签即失效。 */
export const PENDING_AUTH_KEY = 'pending_auth'
/** 重发验证邮件冷却秒数，避免连续打 PocketBase requestVerification。 */
export const RESEND_COOLDOWN_SEC = 60

/** 暂存的待验证凭据，只放 session，不进 localStorage。 */
export type PendingAuth = {
  email: string
  password: string
}

type AuthPhase = 'login' | 'register' | 'pending'

type PendingAuthBindings = {
  phase: AuthPhase
  email: string
  password: string
  busy: boolean
  setPhase: (phase: AuthPhase) => void
  setEmail: (value: string) => void
  setPassword: (value: string) => void
  setPasswordConfirm: (value: string) => void
  setDisplayName: (value: string) => void
  setBusy: (busy: boolean) => void
}

/**
 * @description 读取 session 里的待验证凭据。JSON 损坏、非对象或缺邮箱/密码一律当没有。
 * @returns 邮箱与密码都非空才返回；否则 null，避免半残凭据把页面卡在 pending
 */
export function readPendingAuth(): PendingAuth | null {
  try {
    const raw = sessionStorage.getItem(PENDING_AUTH_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    // 缺字段时 ?? ''，避免 String(undefined) 变成 "undefined"
    const email = String((parsed as PendingAuth).email ?? '').trim()
    const password = String((parsed as PendingAuth).password ?? '')
    if (!email || !password) return null
    return { email, password }
  } catch {
    // JSON 损坏或 sessionStorage 不可用：当没有待验证会话，回到登录而不是抛到界面
    return null
  }
}

/** 把待验证邮箱和密码写入 session，刷新后 pending 页还能续上。 */
export function savePendingAuth(auth: PendingAuth): void {
  sessionStorage.setItem(PENDING_AUTH_KEY, JSON.stringify(auth))
}

/** 验证完成或用户返回登录时清掉暂存凭据，避免下次打开又进 pending。 */
export function clearPendingAuth(): void {
  sessionStorage.removeItem(PENDING_AUTH_KEY)
}

/**
 * @description 待验证会话：重发冷却、轮询是否已验证，以及进入 / 离开 pending。
 * @param bindings 登录页当前阶段、表单值和对应 setter
 * @returns resendLeft 剩余冷却秒数，以及进入 pending、返回登录、重发验证邮件
 */
export function usePendingAuth({
  phase,
  email,
  password,
  busy,
  setPhase,
  setEmail,
  setPassword,
  setPasswordConfirm,
  setDisplayName,
  setBusy,
}: PendingAuthBindings) {
  const [resendLeft, setResendLeft] = useState(0)
  const resendCooling = resendLeft > 0

  // 冷却中每秒减 1；resendCooling 变 false 时 effect 清理 interval，避免到 0 后仍空转
  useEffect(() => {
    if (!resendCooling) return
    const timer = window.setInterval(() => {
      setResendLeft((left) => Math.max(0, left - 1))
    }, 1000) // 1 秒一跳，与按钮「N 秒后可重新发送」对齐
    return () => window.clearInterval(timer)
  }, [resendCooling])

  // pending 时轮询登录：成功只说明邮箱已验证，随即清 token 并回到登录，不自动 onAuthed
  useEffect(() => {
    if (phase !== 'pending') return

    // session 读失败时用当前表单邮箱/密码继续探测，避免凭据只活在 state 里却停轮询
    const auth = readPendingAuth() ?? {
      email: normalizeAuthEmail(email),
      password,
    }
    if (!auth.email || !auth.password) return

    // 卸载或 phase/凭据变化后丢掉迟到结果，并清掉探测写上的 authStore
    let cancelled = false

    async function probe() {
      try {
        await pb.collection('users').authWithPassword(auth.email, auth.password)
        if (cancelled) {
          // 组件已卸仍可能写入 token，必须清掉，避免半登录残留
          pb.authStore.clear()
          return
        }
        // 服务端若未要求 verified，authWithPassword 也会成功；必须看 record.verified
        // 否则会误报「已验证」、登录再进 pending，造成图2闪一下
        if (!pb.authStore.record?.verified) {
          pb.authStore.clear()
          return
        }
        // 真正已验证：清探测 token，回登录表单，不自动 onAuthed
        pb.authStore.clear()
        clearPendingAuth()
        setPhase('login')
        setPasswordConfirm('')
        showToast('邮箱已验证，请登录')
      } catch {
        // 仍未验证，或瞬时错误：吞掉异常继续轮询，不打断 pending 页
        // still unverified or transient error — keep polling
      }
    }

    void probe()
    const timer = window.setInterval(() => {
      void probe()
    }, 3000) // 3 秒一次：点完邮件不必等太久，又避免打爆 auth

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [phase, email, password])

  /** 写入待验证凭据、切到 pending，并开始重发冷却。 */
  function enterPending(nextEmail: string, nextPassword: string) {
    const normalized = normalizeAuthEmail(nextEmail)
    const auth = { email: normalized, password: nextPassword }
    savePendingAuth(auth)
    setEmail(normalized)
    setPassword(nextPassword)
    setPasswordConfirm('')
    setDisplayName('')
    setPhase('pending')
    setResendLeft(RESEND_COOLDOWN_SEC)
  }

  /** 放弃等待：清 session 凭据，回到登录表单。 */
  function backToLogin() {
    clearPendingAuth()
    setPhase('login')
    setPasswordConfirm('')
    setDisplayName('')
  }

  /**
   * 重发验证邮件。PocketBase requestVerification 失败只 toast，不退出 pending。
   */
  async function resendVerification() {
    // session 邮箱优先，没有则用表单；都空则下面直接 return
    const identity = normalizeAuthEmail(readPendingAuth()?.email || email)
    if (!identity || resendLeft > 0 || busy) return
    setBusy(true)
    try {
      await pb.collection('users').requestVerification(identity)
      setResendLeft(RESEND_COOLDOWN_SEC)
      showToast('验证邮件已重新发送')
    } catch (error) {
      // 发送失败：展示 Error.message，非 Error 用兜底文案；保持 pending 让用户稍后重试
      showToast(error instanceof Error ? error.message : '发送失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

  return { resendLeft, enterPending, backToLogin, resendVerification }
}
