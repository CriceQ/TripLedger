import CenterModal from '@/components/ui/CenterModal'
import type { LedgerRow } from '@/components/business/ledger/types'
import { labelOf } from '@/components/business/ledger/types'

type Props = {
  open: boolean
  busy: boolean
  selfUserId: string
  actionSpace: LedgerRow | null
  onClose: () => void
  onConfirm: () => void
}

/** 共享账本解散确认 */
export default function LedgerDissolveConfirmModal({
  open,
  busy,
  selfUserId,
  actionSpace,
  onClose,
  onConfirm,
}: Props) {
  return (
    <CenterModal
      open={open && Boolean(actionSpace)}
      title={actionSpace ? `确认解散「${labelOf(actionSpace, selfUserId)}」吗？` : '确认解散'}
      onClose={() => {
        if (busy) return
        onClose()
      }}
      onConfirm={onConfirm}
      confirmLabel="解散账本"
      cancelLabel="取消"
      confirmDisabled={busy || !actionSpace}
    >
      <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-mute-soft">
        {actionSpace
          ? `该账本已分享给 ${actionSpace.memberCount} 人，解散将清空所有人的数据，是否继续？`
          : ''}
      </p>
    </CenterModal>
  )
}
