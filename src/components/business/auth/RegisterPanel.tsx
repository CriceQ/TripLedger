/**
 * @file 注册表单面板
 */
import type { FormEvent } from 'react'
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

type RegisterPanelProps = {
  usingDefaultServer: boolean
  handleSubmit: (event: FormEvent<HTMLFormElement>) => void
  displayName: string
  setDisplayName: (value: string) => void
  email: string
  setEmail: (value: string) => void
  password: string
  setPassword: (value: string) => void
  passwordConfirm: string
  setPasswordConfirm: (value: string) => void
  busy: boolean
  setPhase: (phase: 'login') => void
  serverOpen: boolean
  forceServerConfig: boolean
  setServerOpen: (open: boolean) => void
  setForceServerConfig: (forced: boolean) => void
  setUsingDefaultServer: (using: boolean) => void
}

export function RegisterPanel({
  usingDefaultServer,
  handleSubmit,
  displayName,
  setDisplayName,
  email,
  setEmail,
  password,
  setPassword,
  passwordConfirm,
  setPasswordConfirm,
  busy,
  setPhase,
  serverOpen,
  forceServerConfig,
  setServerOpen,
  setForceServerConfig,
  setUsingDefaultServer,
}: RegisterPanelProps) {
  return (
    <AuthShell
      compact
      subtitle="创建账号，验证邮箱后即可登录"
      notice={
        usingDefaultServer ? (
          <p className="mt-2 text-center text-[11px] font-light leading-relaxed text-mute-warm-soft">
            当前为开发者默认服务器，建议在底部配置您自己的服务器。
          </p>
        ) : null
      }
    >
      <form className="space-y-3.5" onSubmit={handleSubmit}>
        <AuthField label="用户名">
          <AuthTextInput
            type="text"
            autoComplete="nickname"
            enterKeyHint="next"
            maxLength={10}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </AuthField>
        <AuthField label="邮箱">
          <AuthTextInput
            type="email"
            inputMode="email"
            autoComplete="email"
            enterKeyHint="next"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </AuthField>
        <AuthField label="密码">
          <AuthPasswordInput
            autoComplete="new-password"
            enterKeyHint="next"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </AuthField>
        <AuthField label="确认密码">
          <AuthPasswordInput
            autoComplete="new-password"
            enterKeyHint="go"
            value={passwordConfirm}
            onChange={(event) => setPasswordConfirm(event.target.value)}
          />
        </AuthField>
        <div className="space-y-3 pt-2">
          <AuthSubmitButton busy={busy} idleLabel="注册" busyLabel="注册中..." />
          <AuthSwitchLink
            prefix="已有账号？"
            action="去登录"
            disabled={busy}
            onClick={() => {
              setPhase('login')
              setPasswordConfirm('')
              setDisplayName('')
            }}
          />
          <AuthServerLink disabled={busy} onClick={() => setServerOpen(true)} />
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
