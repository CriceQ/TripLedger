/**
 * @file 登录 / 注册 / 邮箱待验证
 * @description
 * 三态：login、register、pending。未验证账号的邮箱和密码写入 sessionStorage，
 * pending 页轮询 authWithPassword，确认 verified 后清掉探测登录并回到登录表单，不自动进应用。
 * 未配置自有 PocketBase 时强制打开服务器配置，避免打到开发者默认地址。
 */
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  isUsingDefaultPocketBaseUrl,
  needsForcedServerConfig,
  pb,
} from '../api/pocketbase'
import ServerConfigModal from './ServerConfigModal'
import { showToast } from './Toast'

/** 下划线输入：透明底，聚焦时底边加深，和登录页轻量风格一致。 */
const lineField =
  'w-full min-w-0 border-b border-[#d4d4cf] bg-transparent px-0 py-2 font-light text-[#4a5568] transition-colors duration-500 ease-in-out focus:outline-none focus:border-b-gray-400'

/** sessionStorage 键：待验证的邮箱与密码，刷新后仍停在 pending，关标签即失效。 */
const PENDING_AUTH_KEY = 'pending_auth'
/** 重发验证邮件冷却秒数，避免连续打 PocketBase requestVerification。 */
const RESEND_COOLDOWN_SEC = 60

/** 登录页阶段：登录、注册、等待邮箱验证。 */
type Phase = 'login' | 'register' | 'pending'

/** 暂存的待验证凭据，只放 session，不进 localStorage。 */
type PendingAuth = {
  email: string
  password: string
}

/**
 * @description 把 PocketBase / 网络异常收成状态码、文案和小写 JSON，供后续分支匹配。
 * @param error 未知异常，可能不是 Error 对象
 * @returns status 可能缺失（断网）；message 已 trim；blob 为 response 或 message 的小写序列化
 */
function getAuthErrorParts(error: unknown): {
  status?: number
  message: string
  blob: string
} {
  // 非对象无法拆字段：空值兜底成通用「操作失败」，blob 留空以便后续 includes 为 false
  if (!error || typeof error !== 'object') {
    return { message: '操作失败', blob: '' }
  }
  const err = error as {
    message?: string
    status?: number
    response?: { message?: string; data?: Record<string, { message?: string; code?: string }> }
  }
  // 响应文案优先，否则 Error.message；都没有则空串，避免 undefined 进入 includes
  const message = String(err.response?.message || err.message || '').trim()
  // 没有 response 时退回 message，再没有则空串，保证 stringify 得到可检索文本
  const blob = JSON.stringify(err.response ?? err.message ?? '').toLowerCase()
  return { status: err.status, message, blob }
}

/**
 * @description
 * 只认明确的未验证 / auth rule 文案，绝不把笼统的 Failed to authenticate 当成未验证。
 * 命中：verified = true、only verified、verified 且 auth rule、email not verified、not verified。
 * Explicit unverified / auth-rule messages only — never generic Failed to authenticate.
 */
function isUnverifiedAuthError(error: unknown): boolean {
  const { blob } = getAuthErrorParts(error)
  return (
    blob.includes('verified = true') ||
    blob.includes('only verified') ||
    (blob.includes('verified') && blob.includes('auth rule')) ||
    blob.includes('email not verified') ||
    blob.includes('not verified')
  )
}

/**
 * @description 400 且文案为 Failed to authenticate（含句号，或 blob 内嵌）时，视为账号或密码错误。
 */
function isFailedAuthenticate(error: unknown): boolean {
  const { status, message, blob } = getAuthErrorParts(error)
  return (
    status === 400 &&
    (message.toLowerCase() === 'failed to authenticate.' ||
      message.toLowerCase() === 'failed to authenticate' ||
      blob.includes('failed to authenticate'))
  )
}

/**
 * @description 把认证异常译成给用户看的中文。无 status 视为连不上服务器。
 * @param mode 注册侧重「邮箱已注册」；登录侧重未验证与鉴权失败
 * @returns 可直接 toast 的短句；字段级 message 用中文分号拼接
 */
function formatAuthError(error: unknown, mode: 'login' | 'register'): string {
  const { status, message, blob } = getAuthErrorParts(error)
  // 没有 HTTP status：多半是断网或 PocketBase 客户端没发出去
  if (!status) return '无法连接服务器，请检查网络后重试'

  if (mode === 'register' && blob.includes('email')) {
    return '该邮箱已被注册'
  }
  if (mode === 'login' && isUnverifiedAuthError(error)) {
    return '请先完成邮箱验证后再登录'
  }
  if (mode === 'login' && isFailedAuthenticate(error)) {
    return '账号不存在或密码错误'
  }

  const err = error as {
    response?: { message?: string; data?: Record<string, { message?: string }> }
  }
  // 字段错误优先；没有则响应 message、本地 message，最后兜底「操作失败」
  const field = err.response?.data
    ? Object.values(err.response.data)
        .map((item) => item?.message)
        .filter(Boolean)
        .join('；')
    : ''
  return field || err.response?.message || message || '操作失败'
}

/**
 * @description 读取 session 里的待验证凭据。JSON 损坏、非对象或缺邮箱/密码一律当没有。
 * @returns 邮箱与密码都非空才返回；否则 null，避免半残凭据把页面卡在 pending
 */
function readPendingAuth(): PendingAuth | null {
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
function savePendingAuth(auth: PendingAuth): void {
  sessionStorage.setItem(PENDING_AUTH_KEY, JSON.stringify(auth))
}

/** 验证完成或用户返回登录时清掉暂存凭据，避免下次打开又进 pending。 */
function clearPendingAuth(): void {
  sessionStorage.removeItem(PENDING_AUTH_KEY)
}

/**
 * @description 注册失败是否因为邮箱字段冲突。只看序列化后的小写文本是否含 email。
 * 非对象异常同样 stringify，避免漏掉字符串型错误。
 */
function isEmailAlreadyRegistered(error: unknown): boolean {
  const blob = JSON.stringify(
    error && typeof error === 'object'
      ? ((error as { response?: unknown; message?: unknown }).response ??
          (error as { message?: unknown }).message ??
          error)
      : error,
  ).toLowerCase()
  return blob.includes('email')
}

type LoginProps = {
  /** 邮箱已验证且 authWithPassword 成功后通知上层进入应用。 */
  onAuthed: () => void
}

/**
 * @description 登录、注册与邮箱待验证三态页。已验证登录成功后调用 onAuthed。
 * @param props.onAuthed 鉴权完成且 record.verified 为真时回调
 */
export default function Login({ onAuthed }: LoginProps) {
  const initialPending = readPendingAuth()
  // 刷新后 session 里还有待验证凭据就停在 pending，避免用户以为注册丢了
  const [phase, setPhase] = useState<Phase>(() => (initialPending ? 'pending' : 'login'))
  const [displayName, setDisplayName] = useState('')
  // 没有暂存邮箱时用空串，保证受控 input 的 value 不是 undefined
  const [email, setEmail] = useState(() => initialPending?.email ?? '')
  const [password, setPassword] = useState(() => initialPending?.password ?? '')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [resendLeft, setResendLeft] = useState(0)
  const [forceServerConfig, setForceServerConfig] = useState(() =>
    needsForcedServerConfig(),
  )
  const [serverOpen, setServerOpen] = useState(() => needsForcedServerConfig())
  const [usingDefaultServer, setUsingDefaultServer] = useState(() =>
    isUsingDefaultPocketBaseUrl(),
  )

  const resendCooling = resendLeft > 0

  // 挂载后再读一次：WebView 恢复或地址刚写入后，强制配置与「是否默认服务器」可能已变
  useEffect(() => {
    const forced = needsForcedServerConfig()
    setForceServerConfig(forced)
    setUsingDefaultServer(isUsingDefaultPocketBaseUrl())
    if (forced) setServerOpen(true)
  }, [])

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
      email: email.trim(),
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
        // 探测成功只证明已验证，仍要求用户在登录页手动提交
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
    const auth = { email: nextEmail, password: nextPassword }
    savePendingAuth(auth)
    setEmail(nextEmail)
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
    const identity = (readPendingAuth()?.email || email).trim()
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

  /**
   * 提交登录或注册。未配置自有服务器则强制弹窗并中止。
   * 注册：create 成功后发验证信（发信失败仍进 pending）；邮箱已存在则再试登录，
   * 区分密码错误、未验证、已验证。
   * 登录：未验证则清 token、尝试发信并进 pending；已验证则清 pending 并 onAuthed。
   * 外层 catch 只覆盖登录请求；注册错误在内层处理，避免和登录文案混在一起。
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (needsForcedServerConfig()) {
      setForceServerConfig(true)
      setServerOpen(true)
      showToast('请先配置您自己的服务器地址')
      return
    }
    const identity = email.trim()
    const name = displayName.trim()
    if (!identity || !password) {
      showToast('请填写邮箱和密码')
      return
    }
    if (phase === 'register') {
      // 2–10：与下方 toast 一致，过短/过长昵称不打到 users.create
      if (name.length < 2 || name.length > 10) {
        showToast('用户名需为 2-10 个字符')
        return
      }
      // 8：PocketBase 默认密码下限，提前拦住以免只拿到英文校验错误
      if (password.length < 8) {
        showToast('密码长度必须至少 8 位')
        return
      }
      if (password !== passwordConfirm) {
        showToast('两次输入的密码不一致')
        return
      }
    }

    setBusy(true)
    try {
      if (phase === 'register') {
        try {
          await pb.collection('users').create({
            email: identity,
            password,
            passwordConfirm,
            name,
          })
          try {
            await pb.collection('users').requestVerification(identity)
          } catch {
            // 账号已创建但发信失败：仍进入 pending，用户可稍后重发
            // still enter pending; user can resend
          }
          enterPending(identity, password)
          showToast('请去邮箱认证')
        } catch (error) {
          if (isEmailAlreadyRegistered(error)) {
            // 账号已存在：只有密码正确且尚未验证时才进入 pending
            // Account exists: only enter pending when password is correct and unverified.
            try {
              await pb.collection('users').authWithPassword(identity, password)
              if (!pb.authStore.record?.verified) {
                pb.authStore.clear()
                try {
                  await pb.collection('users').requestVerification(identity)
                } catch {
                  // 忽略发信失败，仍然进入待验证
                  // ignore send failure; still enter pending
                }
                enterPending(identity, password)
                showToast('请前往邮箱完成验证')
                return
              }
              pb.authStore.clear()
              showToast('该邮箱已注册，请直接登录')
              setPhase('login')
              return
            } catch (loginError) {
              // 密码错误且不是未验证规则：提示用正确密码登录，不进 pending
              if (isFailedAuthenticate(loginError) && !isUnverifiedAuthError(loginError)) {
                showToast('该邮箱已注册，请使用正确密码登录')
                return
              }
              if (isUnverifiedAuthError(loginError)) {
                try {
                  await pb.collection('users').requestVerification(identity)
                } catch {
                  // 忽略发信异常：不 toast、不中断，接着仍进入待验证
                  // ignore
                }
                enterPending(identity, password)
                showToast('请前往邮箱完成验证')
                return
              }
              showToast(`注册失败：${formatAuthError(error, 'register')}`)
              return
            }
          }
          showToast(`注册失败：${formatAuthError(error, 'register')}`)
        }
        return
      }

      await pb.collection('users').authWithPassword(identity, password)
      if (!pb.authStore.record?.verified) {
        // 登录接口放行了未验证用户：清掉 token，改走待验证，不能 onAuthed
        pb.authStore.clear()
        try {
          await pb.collection('users').requestVerification(identity)
        } catch {
          // 发信失败仍进入 pending，用户可重发
          // still enter pending; user can resend
        }
        enterPending(identity, password)
        showToast('请前往邮箱完成验证')
        return
      }
      clearPendingAuth()
      showToast('登录成功')
      onAuthed()
    } catch (error) {
      // authWithPassword 失败：密码错直接提示；未验证则发信并进 pending；其余用 formatAuthError
      if (isFailedAuthenticate(error) && !isUnverifiedAuthError(error)) {
        showToast('账号不存在或密码错误')
        return
      }
      if (isUnverifiedAuthError(error)) {
        try {
          await pb.collection('users').requestVerification(identity)
        } catch {
          // 忽略发信失败，仍然进入待验证
          // ignore send failure; still enter pending
        }
        enterPending(identity, password)
        showToast('请前往邮箱完成验证')
        return
      }
      showToast(`登录失败：${formatAuthError(error, 'login')}`)
    } finally {
      setBusy(false)
    }
  }

  if (phase === 'pending') {
    // session 邮箱优先，没有则用表单；展示层再兜底成破折号
    const pendingEmail = (readPendingAuth()?.email || email).trim()
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center bg-[#f5f5f4] px-6 text-[#4a5568]">
        <div className="rounded-2xl border border-[#d4d4cf]/50 bg-white/80 p-8 shadow-sm">
          <h1 className="text-center text-2xl font-extralight tracking-widest text-[#4a5568]">
            拾旅
          </h1>
          <p className="mt-2 text-center text-sm font-light text-[#787774]">
            请前往邮箱完成验证
          </p>
          <p className="mt-6 break-all text-center text-sm font-light text-[#4a5568]">
            {/* 邮箱都空时用破折号占位，避免一块空白 */}
            {pendingEmail || '—'}
          </p>
          <p className="mt-2 text-center text-sm font-light text-[#787774]">
            验证邮件已发送，请点击邮件中的链接
          </p>
          <div className="mt-8 space-y-4">
            <button
              className="w-full rounded-xl bg-[#4a5568] py-3 font-light text-white transition-opacity active:opacity-80 disabled:opacity-60"
              type="button"
              disabled={busy || resendLeft > 0 || !pendingEmail}
              onClick={() => {
                void resendVerification()
              }}
            >
              {resendLeft > 0 ? `${resendLeft} 秒后可重新发送` : '重新发送验证邮件'}
            </button>
            <button
              className="min-h-11 w-full text-sm font-light text-[#787774] transition-opacity active:opacity-70"
              type="button"
              disabled={busy}
              onClick={backToLogin}
            >
              返回登录
            </button>
          </div>
        </div>
        <ServerConfigModal
          open={serverOpen}
          required={forceServerConfig}
          onClose={() => {
            // 强制配置未完成时不准关，否则会带着默认服务器继续注册
            if (forceServerConfig) return
            setServerOpen(false)
          }}
          onSaved={() => {
            setForceServerConfig(needsForcedServerConfig())
            setUsingDefaultServer(isUsingDefaultPocketBaseUrl())
          }}
        />
      </div>
    )
  }

  const isRegister = phase === 'register'

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center bg-[#f5f5f4] px-6 text-[#4a5568]">
      <h1 className="text-center text-2xl font-extralight tracking-wide">拾旅</h1>
      <p className="mt-3 text-center text-sm font-light text-[#787774]">
        {isRegister ? '创建账号，验证邮箱后即可登录' : '验证通过后登录，与另一半同步记账'}
      </p>
      {usingDefaultServer ? (
        <p className="mt-3 text-center text-[11px] font-light leading-relaxed text-[#c4c4c0]">
          当前为开发者默认服务器，建议在底部配置您自己的服务器。
        </p>
      ) : null}
      <form className="mt-12 space-y-6" onSubmit={handleSubmit}>
        {isRegister ? (
          <label className="block space-y-1.5">
            <span className="text-xs font-light text-[#787774]">用户名</span>
            <input
              className={lineField}
              type="text"
              autoComplete="nickname"
              maxLength={10} // 与校验上限 10 个字符一致，输入框先截断
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </label>
        ) : null}
        <label className="block space-y-1.5">
          <span className="text-xs font-light text-[#787774]">邮箱</span>
          <input
            className={lineField}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-light text-[#787774]">密码</span>
          <input
            className={lineField}
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {isRegister ? (
          <label className="block space-y-1.5">
            <span className="text-xs font-light text-[#787774]">确认密码</span>
            <input
              className={lineField}
              type="password"
              autoComplete="new-password"
              value={passwordConfirm}
              onChange={(event) => setPasswordConfirm(event.target.value)}
            />
          </label>
        ) : null}
        <div className="space-y-4 pt-4">
          <button
            className="min-h-12 w-full rounded-xl bg-gradient-to-r from-[#4a5568] to-[#3b4252] px-5 font-light text-white transition-opacity active:opacity-80 disabled:opacity-60"
            type="submit"
            disabled={busy}
          >
            {isRegister ? '注册' : '登录'}
          </button>
          <button
            className="min-h-11 w-full text-sm font-light text-[#787774] transition-colors duration-500 hover:text-[#4a5568]"
            type="button"
            disabled={busy}
            onClick={() => {
              setPhase(isRegister ? 'login' : 'register')
              setPasswordConfirm('')
              setDisplayName('')
            }}
          >
            {isRegister ? '已有账号？去登录' : '没有账号？去注册'}
          </button>
          <button
            className="min-h-10 w-full text-[11px] font-light text-[#c4c4c0] transition-opacity active:opacity-70"
            type="button"
            disabled={busy}
            onClick={() => setServerOpen(true)}
          >
            ⚙️ 配置服务器地址
          </button>
        </div>
      </form>
      <ServerConfigModal
        open={serverOpen}
        required={forceServerConfig}
        onClose={() => {
          // 强制配置未完成时不准关，否则会带着默认服务器继续登录
          if (forceServerConfig) return
          setServerOpen(false)
        }}
        onSaved={() => {
          setForceServerConfig(needsForcedServerConfig())
          setUsingDefaultServer(isUsingDefaultPocketBaseUrl())
        }}
      />
    </div>
  )
}
