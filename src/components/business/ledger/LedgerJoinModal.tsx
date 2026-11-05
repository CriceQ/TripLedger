import { Capacitor } from '@capacitor/core'
import { useEffect, useState } from 'react'
import CenterModal from '@/components/ui/CenterModal'
import ScannerOverlay from '@/pages/ScannerOverlay'
import { showToast } from '@/components/ui/Toast'
import { parseInviteCodeFromPayload } from '@/utils/inviteLink'

type Props = {
  open: boolean
  busy: boolean
  code: string
  onCodeChange: (value: string) => void
  onClose: () => void
  onConfirm: () => void
  /** 扫码解析出邀请码后：填入并自动走加入 */
  onScannedCode: (code: string) => void
}

function ScanLineIcon({ className }: { className?: string }) {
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
      <path d="M7 4H5a1 1 0 0 0-1 1v2" />
      <path d="M17 4h2a1 1 0 0 1 1 1v2" />
      <path d="M7 20H5a1 1 0 0 1-1-1v-2" />
      <path d="M17 20h2a1 1 0 0 0 1-1v-2" />
      <path d="M4 12h16" />
    </svg>
  )
}

/** 通过邀请码加入（可原生扫码） */
export default function LedgerJoinModal({
  open,
  busy,
  code,
  onCodeChange,
  onClose,
  onConfirm,
  onScannedCode,
}: Props) {
  const [scanning, setScanning] = useState(false)
  const canScan = Capacitor.isNativePlatform()

  useEffect(() => {
    if (!open) setScanning(false)
  }, [open])

  function handleScanSuccess(raw: string) {
    setScanning(false)
    const parsed = parseInviteCodeFromPayload(raw)
    if (!parsed) {
      showToast('未识别到有效邀请码')
      return
    }
    onCodeChange(parsed)
    onScannedCode(parsed)
  }

  if (!open && !scanning) return null

  return (
    <>
      {!scanning ? (
        <CenterModal
          open={open}
          title="通过邀请码加入"
          onClose={() => {
            if (busy) return
            onClose()
          }}
          onConfirm={onConfirm}
          confirmLabel="加入"
          cancelLabel="取消"
          confirmDisabled={busy}
        >
          <div className="px-5 pb-2 pt-1">
            <div className="relative">
              <input
                className={`h-11 w-full rounded-lg border border-[#d4d4cf]/80 bg-[#fafaf8] text-center text-sm font-light tracking-[0.28em] text-[#4a5568] outline-none placeholder:tracking-normal placeholder:text-[#9ca3af] focus:border-gray-400/40 ${
                  canScan ? 'pl-3 pr-11' : 'px-3'
                }`}
                inputMode="numeric"
                maxLength={6}
                placeholder="输入 6 位邀请码"
                value={code}
                autoFocus
                disabled={busy}
                onChange={(event) =>
                  onCodeChange(event.target.value.replace(/\D/g, '').slice(0, 6))
                }
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  onConfirm()
                }}
              />
              {canScan ? (
                <button
                  type="button"
                  aria-label="扫码加入"
                  disabled={busy}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-[#6b7280] transition-opacity active:opacity-60 disabled:opacity-40"
                  onClick={() => setScanning(true)}
                >
                  <ScanLineIcon className="h-[18px] w-[18px]" />
                </button>
              ) : null}
            </div>
            {canScan ? (
              <p className="mt-2 text-center text-[11px] font-light text-[#9ca3af]">
                可扫对方邀请二维码，或输入 6 位邀请码
              </p>
            ) : null}
          </div>
        </CenterModal>
      ) : null}

      {scanning ? (
        <ScannerOverlay
          onSuccess={handleScanSuccess}
          onCancel={() => setScanning(false)}
        />
      ) : null}
    </>
  )
}
