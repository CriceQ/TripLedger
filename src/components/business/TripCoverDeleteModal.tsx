import CenterModal from '@/components/ui/CenterModal'

type TripCoverDeleteModalProps = {
  open: boolean
  busy: boolean
  deleteCount: number
  onClose: () => void
  onConfirm: () => void
}

/** 删除行程前的确认。有账单时提示将一并删除。 */
export default function TripCoverDeleteModal({
  open,
  busy,
  deleteCount,
  onClose,
  onConfirm,
}: TripCoverDeleteModalProps) {
  return (
    <CenterModal
      open={open}
      title="删除行程"
      onClose={onClose}
      onConfirm={onConfirm}
      confirmLabel="删除"
      confirmDisabled={busy}
    >
      <p className="px-5 py-4 text-center text-sm font-light text-[#787774]">
        {deleteCount > 0
          ? `将同时删除该行程下的 ${deleteCount} 笔账单，确定继续？`
          : '确定删除这个空行程吗？'}
      </p>
    </CenterModal>
  )
}
