// size-exempt: 邀请码展示/倒计时/刷新复制一体，强相关不宜再拆
import { useEffect, useState } from 'react'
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
}

type InviteView = 'code' | 'qr'

const QR_SIZE = 140

function RefreshIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M21 12a9 9 0 1 1-2.6-6.3" />
      <path d="M21 3v6h-6" />
    </svg>
  )
}

/** 线框二维码图标 */
function QrCodeIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3z" />
      <path d="M20 14v3" />
      <path d="M14 20h3" />
      <path d="M20 20v.01" />
    </svg>
  )
}

/** 线框数字/井号图标（切回验证码） */
function HashIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 9h14" />
      <path d="M5 15h14" />
      <path d="M10 3 8 21" />
      <path d="M16 3l-2 18" />
    </svg>
  )
}

/** 邀请好友：极简数字光环 + 图标切换二维码 */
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
  const [view, setView] = useState<InviteView>('code')
  const joinUrl = inviteCode ? buildInviteJoinUrl(inviteCode) : ''
  const qrReady = Boolean(joinUrl) && !inviteLoading && !inviteExpired
  const progressPct =
    inviteLoading || inviteExpired
      ? 0
      : Math.max(0, Math.min(100, (inviteTimeLeft / INVITE_TTL_SECONDS) * 100))

  useEffect(() => {
    if (open) setView('code')
  }, [open])

  const statusText = inviteLoading
    ? '正在生成邀请码…'
    : inviteExpired
      ? '邀请码已过期，请刷新'
      : `剩余 ${inviteTimeLeft} 秒`

  return (
    <CenterModal open={open} title="邀请好友" onClose={onClose} showFooter={false}>
      <div className="flex flex-col items-center gap-3 px-6 pb-5 pt-1">
        <p className="w-full text-center text-sm font-light leading-relaxed text-mute-warm">
          把邀请码或二维码发给对方，即可加入本账本。
        </p>

        <div className="relative flex min-h-[180px] w-full flex-col items-center justify-center">
          {view === 'code' ? (
            <div
              key="code"
              className="flex w-full flex-col items-center gap-2.5 animate-[inviteFade_240ms_ease-out]"
            >
              <button
                type="button"
                disabled={inviteLoading || inviteExpired || !inviteCode}
                onClick={onCopy}
                aria-label="点击复制邀请码"
                className={`origin-center text-center text-5xl font-light tracking-[0.2em] text-ink transition-transform active:scale-95 disabled:pointer-events-none ${
                  inviteExpired || inviteLoading
                    ? 'cursor-default opacity-30'
                    : 'cursor-pointer'
                }`}
              >
                {inviteLoading ? '······' : inviteCode || '------'}
              </button>

              {!inviteExpired && !inviteLoading ? (
                <div className="mt-4 h-[2px] w-40 overflow-hidden rounded-full bg-line-soft">
                  <div
                    className="h-full rounded-full bg-mute transition-all duration-1000 ease-linear"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              ) : (
                <div className="mt-4 h-[2px] w-40" aria-hidden />
              )}

              <p className="mt-1.5 text-center text-xs font-light text-mute">
                {statusText}
              </p>
            </div>
          ) : (
            <div
              key="qr"
              className="flex w-full flex-col items-center gap-2.5 animate-[inviteSlide_260ms_ease-out]"
            >
              <div
                className={`rounded-xl border border-hairline/40 bg-white p-2.5 ${
                  !qrReady || inviteExpired || inviteLoading ? 'opacity-40' : ''
                }`}
              >
                {qrReady ? (
                  <QRCodeSVG
                    value={joinUrl}
                    size={QR_SIZE}
                    bgColor="#ffffff"
                    fgColor="#4a5568" /* theme.ink */
                    level="M"
                    marginSize={0}
                    title="邀请二维码"
                  />
                ) : (
                  <div
                    className="flex items-center justify-center"
                    style={{ width: QR_SIZE, height: QR_SIZE }}
                  >
                    <span className="px-2 text-center text-xs font-light text-mute-soft">
                      {inviteLoading ? '生成中…' : inviteExpired ? '已过期' : '暂无二维码'}
                    </span>
                  </div>
                )}
              </div>
              <p className="mt-1.5 text-center text-xs font-light text-mute">
                {statusText}
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          aria-label={view === 'code' ? '切换到二维码' : '切换回验证码'}
          className="flex h-8 w-8 items-center justify-center text-mute transition-transform active:scale-95"
          onClick={() => setView((v) => (v === 'code' ? 'qr' : 'code'))}
        >
          {view === 'code' ? (
            <QrCodeIcon className="h-5 w-5" />
          ) : (
            <HashIcon className="h-5 w-5" />
          )}
        </button>

        <div className="flex w-full gap-3">
          <button
            type="button"
            className="inline-flex w-1/2 items-center justify-center gap-1.5 rounded-xl bg-[#f3f4f6] py-3 text-sm font-light text-ink transition-opacity active:opacity-70 disabled:opacity-40"
            disabled={!canRefresh || inviteLoading}
            onClick={onRefresh}
          >
            <RefreshIcon className="h-3.5 w-3.5" />
            刷新
          </button>
          <button
            type="button"
            className="w-1/2 rounded-xl bg-ink py-3 text-sm font-light text-white transition-opacity active:opacity-80 disabled:opacity-40"
            disabled={inviteLoading || inviteExpired}
            onClick={onCopy}
          >
            复制邀请码
          </button>
        </div>
      </div>

      <style>{`
        @keyframes inviteFade {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes inviteSlide {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </CenterModal>
  )
}
