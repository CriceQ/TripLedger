/**
 * @file 登录表单面板
 */
import { useEffect, useRef, type FormEvent } from 'react'
import {
  isUsingDefaultPocketBaseUrl,
  needsForcedServerConfig,
} from '@/api/pocketbase'
import {
  AuthField,
  AuthPasswordInput,
  AuthServerLink,
  AuthShell,
  AuthSubmitButton,
  AuthSwitchLink,
  AuthTextInput,
} from '@/components/business/auth/authFormShared'
import ServerConfigModal from '@/components/business/system/ServerConfigModal'

type LoginPanelProps = {
  usingDefaultServer: boolean
  handleSubmit: (event: FormEvent<HTMLFormElement>) => void
  email: string
  setEmail: (value: string) => void
  password: string
  setPassword: (value: string) => void
  busy: boolean
  /** API 已成功，按钮显示「登录成功...」并锁定 */
  succeeded?: boolean
  /** 邮箱已回填且密码为空时，聚焦密码框便于秒登 */
  focusPassword?: boolean
  setPhase: (phase: 'register') => void
  setPasswordConfirm: (value: string) => void
  setDisplayName: (value: string) => void
  serverOpen: boolean
  forceServerConfig: boolean
  setServerOpen: (open: boolean) => void
  setForceServerConfig: (forced: boolean) => void
  setUsingDefaultServer: (using: boolean) => void
}

export function LoginPanel({
  usingDefaultServer,
  handleSubmit,
  email,
  setEmail,
  password,
  setPassword,
  busy,
  succeeded = false,
  focusPassword = false,
  setPhase,
  setPasswordConfirm,
  setDisplayName,
  serverOpen,
  forceServerConfig,
  setServerOpen,
  setForceServerConfig,
  setUsingDefaultServer,
}: LoginPanelProps) {
  const passwordRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!focusPassword || serverOpen) return
    passwordRef.current?.focus()
  }, [focusPassword, serverOpen])

  return (
    <AuthShell
      subtitle="验证通过后登录，与另一半同步记账"
      notice={
        usingDefaultServer ? (
          <p className="mt-2 text-center text-[11px] font-light leading-relaxed text-mute-warm-soft">
            当前为开发者默认服务器，建议在底部配置您自己的服务器。
          </p>
        ) : null
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <AuthField label="邮箱">
          <AuthTextInput
            type="email"
            inputMode="email"
            autoComplete="email"
            enterKeyHint="next"
            value={email}
            disabled={succeeded}
            onChange={(event) => setEmail(event.target.value)}
          />
        </AuthField>
        <AuthField label="密码">
          <AuthPasswordInput
            inputRef={passwordRef}
            autoComplete="current-password"
            enterKeyHint="go"
            value={password}
            disabled={succeeded}
            onChange={(event) => setPassword(event.target.value)}
          />
        </AuthField>
        <div className="space-y-3 pt-3">
          <AuthSubmitButton
            busy={busy}
            succeeded={succeeded}
            idleLabel="登录"
            busyLabel="登录中..."
            successLabel="登录成功..."
          />
          <AuthSwitchLink
            prefix="没有账号？"
            action="去注册"
            disabled={busy || succeeded}
            onClick={() => {
              setPhase('register')
              setPasswordConfirm('')
              setDisplayName('')
            }}
          />
          <AuthServerLink
            disabled={busy || succeeded}
            onClick={() => setServerOpen(true)}
          />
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
    </AuthShell>
  )
}
