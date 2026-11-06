/**
 * @file 注册表单面板
 */
import type { FormEvent } from 'react'
import {
  isUsingDefaultPocketBaseUrl,
  needsForcedServerConfig,
} from '@/api/pocketbase'
import ServerConfigModal from '@/components/business/system/ServerConfigModal'

/** 下划线输入：透明底，聚焦时底边加深，和登录页轻量风格一致。 */
const lineField =
  'w-full min-w-0 border-b border-[#d4d4cf] bg-transparent px-0 py-2 font-light text-[#4a5568] transition-colors duration-500 ease-in-out focus:outline-none focus:border-b-gray-400'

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
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center bg-[#f5f5f4] px-6 text-[#4a5568]">
      <h1 className="text-center text-2xl font-extralight tracking-wide">拾旅</h1>
      <p className="mt-3 text-center text-sm font-light text-[#787774]">
        创建账号，验证邮箱后即可登录
      </p>
      {usingDefaultServer ? (
        <p className="mt-3 text-center text-[11px] font-light leading-relaxed text-[#c4c4c0]">
          当前为开发者默认服务器，建议在底部配置您自己的服务器。
        </p>
      ) : null}
      <form className="mt-12 space-y-6" onSubmit={handleSubmit}>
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
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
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
        <div className="space-y-4 pt-4">
          <button
            className="min-h-12 w-full rounded-xl bg-gradient-to-r from-[#4a5568] to-[#3b4252] px-5 font-light text-white transition-opacity active:opacity-80 disabled:opacity-60"
            type="submit"
            disabled={busy}
          >
            注册
          </button>
          <button
            className="min-h-11 w-full text-sm font-light text-[#787774] transition-colors duration-500 hover:text-[#4a5568]"
            type="button"
            disabled={busy}
            onClick={() => {
              setPhase('login')
              setPasswordConfirm('')
              setDisplayName('')
            }}
          >
            已有账号？去登录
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
