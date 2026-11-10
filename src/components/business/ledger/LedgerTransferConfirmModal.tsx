import type { SpaceMemberInfo } from '@/api/spaces'
import CenterModal from '@/components/ui/CenterModal'

type Props = {
  target: SpaceMemberInfo | null
  busy: boolean
  onClose: () => void
  onConfirm: () => void
}

/** 转让群主确认 */
export default function LedgerTransferConfirmModal({
  target,
  busy,
  onClose,
  onConfirm,
}: Props) {
  return (
    <CenterModal
      open={Boolean(target)}
      title={target ? `确认将群主转让给 ${target.name} 吗？` : '转让群主'}
      onClose={() => {
        if (busy) return
        onClose()
      }}
      onConfirm={onConfirm}
      confirmLabel="确认转让"
      cancelLabel="取消"
      confirmDisabled={busy || !target}
    >
      <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-mute-soft">
        转让后你将变为普通成员，对方将获得解散与邀请管理权限。
      </p>
    </CenterModal>
  )
}
