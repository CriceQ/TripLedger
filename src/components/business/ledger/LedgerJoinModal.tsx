import CenterModal from '@/components/ui/CenterModal'

type Props = {
  open: boolean
  busy: boolean
  code: string
  onCodeChange: (value: string) => void
  onClose: () => void
  onConfirm: () => void
}

/** 通过邀请码加入 */
export default function LedgerJoinModal({
  open,
  busy,
  code,
  onCodeChange,
  onClose,
  onConfirm,
}: Props) {
  return (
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
        <input
          className="h-11 w-full rounded-lg border border-[#d4d4cf]/80 bg-[#fafaf8] px-3 text-center text-sm font-light tracking-[0.28em] text-[#4a5568] outline-none placeholder:tracking-normal placeholder:text-[#9ca3af] focus:border-gray-400/40"
          inputMode="numeric"
          maxLength={6}
          placeholder="输入 6 位邀请码"
          value={code}
          autoFocus
          onChange={(event) => onCodeChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            onConfirm()
          }}
        />
      </div>
    </CenterModal>
  )
}
