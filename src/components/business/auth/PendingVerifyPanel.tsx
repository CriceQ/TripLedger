/**
 * @file 邮箱待验证面板
 */
import {
  isUsingDefaultPocketBaseUrl,
  needsForcedServerConfig,
} from '@/api/pocketbase'
import ServerConfigModal from '@/components/business/system/ServerConfigModal'

type PendingVerifyPanelProps = {
  pendingEmail: string
  busy: boolean
  resendLeft: number
  resendVerification: () => void
  backToLogin: () => void
  serverOpen: boolean
  forceServerConfig: boolean
  setServerOpen: (open: boolean) => void
  setForceServerConfig: (forced: boolean) => void
  setUsingDefaultServer: (using: boolean) => void
}

export function PendingVerifyPanel({
  pendingEmail,
  busy,
  resendLeft,
  resendVerification,
  backToLogin,
  serverOpen,
  forceServerConfig,
  setServerOpen,
  setForceServerConfig,
  setUsingDefaultServer,
}: PendingVerifyPanelProps) {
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
