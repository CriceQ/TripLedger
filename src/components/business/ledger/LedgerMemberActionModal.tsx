import type { SpaceMemberInfo } from '@/api/spaces'
import CenterModal from '@/components/ui/CenterModal'

type Props = {
  target: SpaceMemberInfo | null
  busy: boolean
  onClose: () => void
  onTransfer: () => void
  onRemove: () => void
}

/** 群主点他人：设为群主 / 移出 */
export default function LedgerMemberActionModal({
  target,
  busy,
  onClose,
  onTransfer,
  onRemove,
}: Props) {
  return (
    <CenterModal
      open={Boolean(target)}
      title={target ? target.name : '成员'}
      onClose={() => {
        if (busy) return
        onClose()
      }}
      showFooter={false}
    >
      <div className="px-2 pb-3 pt-1">
        <button
          type="button"
          className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
          disabled={busy}
          onClick={onTransfer}
        >
          设为群主
        </button>
        <button
          type="button"
          className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#d4a0a0] transition-colors active:bg-[#fafaf8]"
          disabled={busy}
          onClick={onRemove}
        >
          移出账本
        </button>
        <button
          type="button"
          className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#9ca3af] transition-colors active:bg-[#fafaf8]"
          onClick={onClose}
        >
          取消
        </button>
      </div>
    </CenterModal>
  )
}
