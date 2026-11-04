import CenterModal from '@/components/ui/CenterModal'

type Props = {
  open: boolean
  busy: boolean
  canAct: boolean
  onClose: () => void
  onTransfer: () => void
  onDissolve: () => void
}

/** 群主无法直接退出共享账本 */
export default function LedgerOwnerGateModal({
  open,
  busy,
  canAct,
  onClose,
  onTransfer,
  onDissolve,
}: Props) {
  return (
    <CenterModal
      open={open}
      title="无法直接退出"
      onClose={() => {
        if (busy) return
        onClose()
      }}
      showFooter={false}
    >
      <div className="space-y-4 px-5 pb-5 pt-1">
        <p className="text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          你是群主，无法直接退出。请先转让群主或解散账本。
        </p>
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-center rounded-xl border border-[#4a5568]/20 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
          disabled={busy || !canAct}
          onClick={onTransfer}
        >
          去转让
        </button>
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-center rounded-xl border border-[#d4a0a0]/40 text-sm font-light text-[#d4a0a0] transition-opacity active:opacity-70"
          disabled={busy}
          onClick={onDissolve}
        >
          去解散
        </button>
        <button
          type="button"
          className="min-h-10 w-full text-sm font-light text-[#9ca3af]"
          onClick={onClose}
        >
          取消
        </button>
      </div>
    </CenterModal>
  )
}
