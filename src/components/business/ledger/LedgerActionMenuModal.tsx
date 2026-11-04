import CenterModal from '@/components/ui/CenterModal'
import type { LedgerRow } from '@/components/business/ledger/types'
import { dangerLabel, labelOf } from '@/components/business/ledger/types'

type Props = {
  open: boolean
  busy: boolean
  actionSpace: LedgerRow | null
  onClose: () => void
  onOpenMembers: () => void
  onOpenInvite: () => void
  onOpenRename: () => void
  onOpenDanger: () => void
}

/** Action sheet（…）：邀请 / 成员 / 改名 / 删除解散 */
export default function LedgerActionMenuModal({
  open,
  busy,
  actionSpace,
  onClose,
  onOpenMembers,
  onOpenInvite,
  onOpenRename,
  onOpenDanger,
}: Props) {
  return (
    <CenterModal
      open={open}
      title={actionSpace ? labelOf(actionSpace) : '账本'}
      onClose={onClose}
      showFooter={false}
    >
      {actionSpace ? (
        <div className="px-2 pb-3 pt-1">
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
            disabled={busy}
            onClick={onOpenMembers}
          >
            查看成员
          </button>
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
            disabled={busy}
            onClick={onOpenInvite}
          >
            邀请成员
          </button>
          {actionSpace.isOwner ? (
            <button
              type="button"
              className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
              disabled={busy}
              onClick={onOpenRename}
            >
              修改名称
            </button>
          ) : null}
          <div className="mx-3 border-t border-[#e9e9e7]" />
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#d4a0a0] transition-colors active:bg-[#fafaf8]"
            disabled={busy}
            onClick={onOpenDanger}
          >
            {actionSpace.isOwner && actionSpace.memberCount > 1
              ? '解散账本'
              : dangerLabel(actionSpace)}
          </button>
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#9ca3af] transition-colors active:bg-[#fafaf8]"
            onClick={onClose}
          >
            取消
          </button>
        </div>
      ) : null}
    </CenterModal>
  )
}
