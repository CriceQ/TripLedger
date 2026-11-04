import CenterModal from '@/components/ui/CenterModal'

type Props = {
  open: boolean
  count: number
  batchDeleting: boolean
  confirmDisabled: boolean
  onClose: () => void
  onConfirm: () => void
}

/** 批量删除确认 */
export default function LedgerBatchConfirmModal({
  open,
  count,
  batchDeleting,
  confirmDisabled,
  onClose,
  onConfirm,
}: Props) {
  return (
    <CenterModal
      open={open}
      title="确认删除"
      onClose={() => {
        if (batchDeleting) return
        onClose()
      }}
      onConfirm={onConfirm}
      confirmLabel={batchDeleting ? '删除中…' : '彻底删除'}
      cancelLabel="取消"
      confirmDisabled={confirmDisabled}
    >
      <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-[#9ca3af]">
        确认彻底删除这 {count} 个账本及所有账单数据吗？
      </p>
    </CenterModal>
  )
}
