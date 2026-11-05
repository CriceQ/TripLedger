import { QRCodeSVG } from 'qrcode.react'
import { INVITE_TTL_SECONDS } from '@/api/spaces'
import CenterModal from '@/components/ui/CenterModal'
import { buildInviteJoinUrl } from '@/utils/inviteLink'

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
  onCopyLink: () => void
}

/** 邀请好友（验证码 + 倒计时 + 二维码 + 复制链接） */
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
  onCopyLink,
}: Props) {
  const joinUrl = inviteCode ? buildInviteJoinUrl(inviteCode) : ''
  const qrReady = Boolean(joinUrl) && !inviteLoading && !inviteExpired

  return (
    <CenterModal open={open} title="邀请好友" onClose={onClose} showFooter={false}>
      <div className="space-y-4 px-5 pb-5 pt-2">
        <p className="text-sm font-light text-[#787774]">
          把邀请码、链接或二维码发给对方，对方即可加入本账本。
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

        <div
          className={`mx-auto flex h-[148px] w-[148px] items-center justify-center rounded-2xl border border-[#e8e8e3] bg-white ${
            qrReady ? '' : 'opacity-30'
          }`}
        >
          {qrReady ? (
            <QRCodeSVG
              value={joinUrl}
              size={140}
              bgColor="#ffffff"
              fgColor="#4a5568"
              level="M"
              marginSize={1}
              title="邀请二维码"
            />
          ) : (
            <span className="px-3 text-center text-xs font-light text-[#9ca3af]">
              {inviteLoading ? '生成中…' : inviteExpired ? '已过期' : '暂无二维码'}
            </span>
          )}
        </div>

        <div className="flex gap-3">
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
            复制邀请码
          </button>
        </div>
        <button
          type="button"
          className="min-h-11 w-full rounded-xl bg-[#4a5568]/10 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70 disabled:opacity-40"
          disabled={inviteLoading || inviteExpired || !joinUrl}
          onClick={onCopyLink}
        >
          复制链接
        </button>
      </div>
    </CenterModal>
  )
}
