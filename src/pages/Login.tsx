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
} from '@/api/pocketbase'
import { LoginPanel } from '@/components/business/auth/LoginPanel'
import { PendingVerifyPanel } from '@/components/business/auth/PendingVerifyPanel'
import { RegisterPanel } from '@/components/business/auth/RegisterPanel'
import { showToast } from '@/components/ui/Toast'
import { clearPendingAuth, readPendingAuth, usePendingAuth } from '@/hooks/usePendingAuth'
import { loadRememberedEmail, saveRememberedEmail } from '@/lib/storage'
import {
  formatAuthError,
  isEmailAlreadyRegistered,
  isFailedAuthenticate,
  isUnverifiedAuthError,
  normalizeAuthEmail,
} from '@/utils/authErrors'

/** 登录页阶段：登录、注册、等待邮箱验证。 */
type Phase = 'login' | 'register' | 'pending'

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
  // pending 优先；否则回填上次登录邮箱（只存邮箱，不存密码）
  const [email, setEmail] = useState(
    () => initialPending?.email ?? loadRememberedEmail(),
  )
  const [password, setPassword] = useState(() => initialPending?.password ?? '')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  /** 登录 API 已成功：按钮锁定为「登录成功...」，短延迟后再 onAuthed 做淡入 */
  const [loginSucceeded, setLoginSucceeded] = useState(false)
  const [forceServerConfig, setForceServerConfig] = useState(() =>
    needsForcedServerConfig(),
  )
  const [serverOpen, setServerOpen] = useState(() => needsForcedServerConfig())
  const [usingDefaultServer, setUsingDefaultServer] = useState(() =>
    isUsingDefaultPocketBaseUrl(),
  )

  // 挂载后再读一次：WebView 恢复或地址刚写入后，强制配置与「是否默认服务器」可能已变
  useEffect(() => {
    const forced = needsForcedServerConfig()
    setForceServerConfig(forced)
    setUsingDefaultServer(isUsingDefaultPocketBaseUrl())
    if (forced) setServerOpen(true)
  }, [])

  const { resendLeft, enterPending, backToLogin, resendVerification } = usePendingAuth({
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
  })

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
    const identity = normalizeAuthEmail(email)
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
    let didSucceed = false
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
      saveRememberedEmail(identity)
      didSucceed = true
      setLoginSucceeded(true)
      showToast('欢迎回来')
      // 先让用户看清成功态，再由 App 淡出登录页并切入主界面
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 600)
      })
      onAuthed()
      return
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
      // 成功路径保持按钮「登录成功...」直到卸载，不要把 busy 清掉
      if (!didSucceed) setBusy(false)
    }
  }

  if (phase === 'pending') {
    // session 邮箱优先，没有则用表单；展示层再兜底成破折号
    const pendingEmail = (readPendingAuth()?.email || email).trim()
    return (
      <PendingVerifyPanel
        pendingEmail={pendingEmail}
        busy={busy}
        resendLeft={resendLeft}
        resendVerification={resendVerification}
        backToLogin={backToLogin}
        serverOpen={serverOpen}
        forceServerConfig={forceServerConfig}
        setServerOpen={setServerOpen}
        setForceServerConfig={setForceServerConfig}
        setUsingDefaultServer={setUsingDefaultServer}
      />
    )
  }

  if (phase === 'register') {
    return (
      <RegisterPanel
        usingDefaultServer={usingDefaultServer}
        handleSubmit={handleSubmit}
        displayName={displayName}
        setDisplayName={setDisplayName}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        passwordConfirm={passwordConfirm}
        setPasswordConfirm={setPasswordConfirm}
        busy={busy}
        setPhase={setPhase}
        serverOpen={serverOpen}
        forceServerConfig={forceServerConfig}
        setServerOpen={setServerOpen}
        setForceServerConfig={setForceServerConfig}
        setUsingDefaultServer={setUsingDefaultServer}
      />
    )
  }

  return (
    <LoginPanel
      usingDefaultServer={usingDefaultServer}
      handleSubmit={handleSubmit}
      email={email}
      setEmail={setEmail}
      password={password}
      setPassword={setPassword}
      busy={busy}
      succeeded={loginSucceeded}
      focusPassword={Boolean(email.trim()) && !password && !loginSucceeded}
      setPhase={setPhase}
      setPasswordConfirm={setPasswordConfirm}
      setDisplayName={setDisplayName}
      serverOpen={serverOpen}
      forceServerConfig={forceServerConfig}
      setServerOpen={setServerOpen}
      setForceServerConfig={setForceServerConfig}
      setUsingDefaultServer={setUsingDefaultServer}
    />
  )
}
