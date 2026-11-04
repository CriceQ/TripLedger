import { INVITE_TTL_SECONDS } from '@/api/spaces'
import CenterModal from '@/components/ui/CenterModal'

type Props = {
  open: boolean
  inviteLoading: boolean
  inviteExpired: boolean
  inviteCode: string
  inviteTimeLeft: number
  canRefresh: boolean
  onClose: () => void
  onRefresh: () => void
  onCopy: () => void
}

/** 邀请好友（验证码 + 倒计时） */
export default function LedgerInviteModal({
  open,
  inviteLoading,
  inviteExpired,
  inviteCode,
  inviteTimeLeft,
  canRefresh,
  onClose,
  onRefresh,
  onCopy,
}: Props) {
  return (
    <CenterModal open={open} title="邀请好友" onClose={onClose} showFooter={false}>
      <div className="space-y-5 px-5 pb-5 pt-2">
        <p className="text-sm font-light text-[#787774]">
          把邀请码发给对方，对方在账本页输入即可加入。
        </p>
        <p
          className={`text-center text-4xl font-light tracking-[0.2em] text-[#4a5568] ${
            inviteExpired || inviteLoading ? 'opacity-30' : ''
          }`}
        >
          {inviteLoading ? '······' : inviteCode || '------'}
        </p>
        <div className="space-y-0">
          <p className="text-center text-[11px] font-light text-[#9ca3af]">
            {inviteLoading
              ? '正在生成邀请码…'
              : inviteExpired
                ? '邀请码已过期'
                : `剩余 ${inviteTimeLeft} 秒`}
          </p>
          {!inviteExpired && !inviteLoading ? (
            <div className="mx-auto my-2 h-0.5 w-full max-w-[220px] overflow-hidden rounded-full bg-[#d4d4cf]/40">
              <div
                className="h-full rounded-full bg-[#4a5568]/50 transition-all duration-1000 ease-linear"
                style={{
                  width: `${Math.max(0, (inviteTimeLeft / INVITE_TTL_SECONDS) * 100)}%`,
                }}
              />
            </div>
          ) : null}
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            className="min-h-11 flex-1 text-sm font-light text-[#787774]"
            onClick={onClose}
          >
            关闭
          </button>
          <button
            type="button"
            className="min-h-11 flex-1 text-sm font-light text-[#787774]"
            disabled={!canRefresh || inviteLoading}
            onClick={onRefresh}
          >
            刷新
          </button>
          <button
            type="button"
            className="min-h-11 flex-1 text-sm font-light text-[#4a5568]"
            disabled={inviteLoading || inviteExpired}
            onClick={onCopy}
          >
            复制
          </button>
        </div>
      </div>
    </CenterModal>
  )
}
