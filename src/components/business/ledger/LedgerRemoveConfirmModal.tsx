import type { SpaceMemberInfo } from '@/api/spaces'
import CenterModal from '@/components/ui/CenterModal'

type Props = {
  target: SpaceMemberInfo | null
  busy: boolean
  onClose: () => void
  onConfirm: () => void
}

/** 移出成员确认 */
export default function LedgerRemoveConfirmModal({
  target,
  busy,
  onClose,
  onConfirm,
}: Props) {
  return (
    <CenterModal
      open={Boolean(target)}
      title={target ? `确认移出 ${target.name} 吗？` : '移出成员'}
      onClose={() => {
        if (busy) return
        onClose()
      }}
      onConfirm={onConfirm}
      confirmLabel="移出"
      cancelLabel="取消"
      confirmDisabled={busy || !target}
    >
      <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-mute-soft">
        移出后对方将无法再查看该账本的账单。
      </p>
    </CenterModal>
  )
}
