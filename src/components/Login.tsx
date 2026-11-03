import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  isUsingDefaultPocketBaseUrl,
  needsForcedServerConfig,
  pb,
} from '../api/pocketbase'
import ServerConfigModal from './ServerConfigModal'
import { showToast } from './Toast'

const lineField =
  'w-full min-w-0 border-b border-[#d4d4cf] bg-transparent px-0 py-2 font-light text-[#4a5568] transition-colors duration-500 ease-in-out focus:outline-none focus:border-b-gray-400'

const PENDING_AUTH_KEY = 'pending_auth'
const RESEND_COOLDOWN_SEC = 60

type Phase = 'login' | 'register' | 'pending'

type PendingAuth = {
  email: string
  password: string
}

function getAuthErrorParts(error: unknown): {
  status?: number
  message: string
  blob: string
} {
  if (!error || typeof error !== 'object') {
    return { message: '操作失败', blob: '' }
  }
  const err = error as {
    message?: string
    status?: number
    response?: { message?: string; data?: Record<string, { message?: string; code?: string }> }
  }
  const message = String(err.response?.message || err.message || '').trim()
  const blob = JSON.stringify(err.response ?? err.message ?? '').toLowerCase()
  return { status: err.status, message, blob }
}

/** Explicit unverified / auth-rule messages only — never generic Failed to authenticate. */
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

function isFailedAuthenticate(error: unknown): boolean {
  const { status, message, blob } = getAuthErrorParts(error)
  return (
    status === 400 &&
    (message.toLowerCase() === 'failed to authenticate.' ||
      message.toLowerCase() === 'failed to authenticate' ||
      blob.includes('failed to authenticate'))
  )
}

function formatAuthError(error: unknown, mode: 'login' | 'register'): string {
  const { status, message, blob } = getAuthErrorParts(error)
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
  const field = err.response?.data
    ? Object.values(err.response.data)
        .map((item) => item?.message)
        .filter(Boolean)
        .join('；')
    : ''
  return field || err.response?.message || message || '操作失败'
}

function readPendingAuth(): PendingAuth | null {
  try {
    const raw = sessionStorage.getItem(PENDING_AUTH_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const email = String((parsed as PendingAuth).email ?? '').trim()
    const password = String((parsed as PendingAuth).password ?? '')
    if (!email || !password) return null
    return { email, password }
  } catch {
    return null
  }
}

function savePendingAuth(auth: PendingAuth): void {
  sessionStorage.setItem(PENDING_AUTH_KEY, JSON.stringify(auth))
}

function clearPendingAuth(): void {
  sessionStorage.removeItem(PENDING_AUTH_KEY)
}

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
  onAuthed: () => void
}

export default function Login({ onAuthed }: LoginProps) {
  const initialPending = readPendingAuth()
  const [phase, setPhase] = useState<Phase>(() => (initialPending ? 'pending' : 'login'))
  const [displayName, setDisplayName] = useState('')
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

  useEffect(() => {
    const forced = needsForcedServerConfig()
    setForceServerConfig(forced)
    setUsingDefaultServer(isUsingDefaultPocketBaseUrl())
    if (forced) setServerOpen(true)
  }, [])

  useEffect(() => {
    if (!resendCooling) return
    const timer = window.setInterval(() => {
      setResendLeft((left) => Math.max(0, left - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendCooling])

  useEffect(() => {
    if (phase !== 'pending') return

    const auth = readPendingAuth() ?? {
      email: email.trim(),
      password,
    }
    if (!auth.email || !auth.password) return

    let cancelled = false

    async function probe() {
      try {
        await pb.collection('users').authWithPassword(auth.email, auth.password)
        if (cancelled) {
          pb.authStore.clear()
          return
        }
        pb.authStore.clear()
        clearPendingAuth()
        setPhase('login')
        setPasswordConfirm('')
        showToast('邮箱已验证，请登录')
      } catch {
        // still unverified or transient error — keep polling
      }
    }

    void probe()
    const timer = window.setInterval(() => {
      void probe()
    }, 3000)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [phase, email, password])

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

  function backToLogin() {
    clearPendingAuth()
    setPhase('login')
    setPasswordConfirm('')
    setDisplayName('')
  }

  async function resendVerification() {
    const identity = (readPendingAuth()?.email || email).trim()
    if (!identity || resendLeft > 0 || busy) return
    setBusy(true)
    try {
      await pb.collection('users').requestVerification(identity)
      setResendLeft(RESEND_COOLDOWN_SEC)
      showToast('验证邮件已重新发送')
    } catch (error) {
      showToast(error instanceof Error ? error.message : '发送失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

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
      if (name.length < 2 || name.length > 10) {
        showToast('用户名需为 2-10 个字符')
        return
      }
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
            // still enter pending; user can resend
          }
          enterPending(identity, password)
          showToast('请去邮箱认证')
        } catch (error) {
          if (isEmailAlreadyRegistered(error)) {
            // Account exists: only enter pending when password is correct and unverified.
            try {
              await pb.collection('users').authWithPassword(identity, password)
              if (!pb.authStore.record?.verified) {
                pb.authStore.clear()
                try {
                  await pb.collection('users').requestVerification(identity)
                } catch {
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
              if (isFailedAuthenticate(loginError) && !isUnverifiedAuthError(loginError)) {
                showToast('该邮箱已注册，请使用正确密码登录')
                return
              }
              if (isUnverifiedAuthError(loginError)) {
                try {
                  await pb.collection('users').requestVerification(identity)
                } catch {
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
        pb.authStore.clear()
        try {
          await pb.collection('users').requestVerification(identity)
        } catch {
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
      if (isFailedAuthenticate(error) && !isUnverifiedAuthError(error)) {
        showToast('账号不存在或密码错误')
        return
      }
      if (isUnverifiedAuthError(error)) {
        try {
          await pb.collection('users').requestVerification(identity)
        } catch {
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
              maxLength={10}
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
