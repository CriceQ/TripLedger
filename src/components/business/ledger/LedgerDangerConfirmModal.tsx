import CenterModal from '@/components/ui/CenterModal'
import type { LedgerRow } from '@/components/business/ledger/types'
import { dangerBody, dangerLabel, dangerTitle } from '@/components/business/ledger/types'

type Props = {
  open: boolean
  busy: boolean
  selfUserId: string
  actionSpace: LedgerRow | null
  onClose: () => void
  onConfirm: () => void
}

/** 退出 / 删除私人账本确认 */
export default function LedgerDangerConfirmModal({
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
      title={actionSpace ? dangerTitle(actionSpace, selfUserId) : '确认'}
      onClose={() => {
        if (busy) return
        onClose()
      }}
      onConfirm={onConfirm}
      confirmLabel={actionSpace ? dangerLabel(actionSpace) : '确定'}
      cancelLabel="取消"
      confirmDisabled={busy || !actionSpace}
    >
      <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-mute-soft">
        {actionSpace ? dangerBody(actionSpace) : ''}
      </p>
    </CenterModal>
  )
}
