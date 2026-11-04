import CenterModal from '@/components/ui/CenterModal'

type Props = {
  open: boolean
  onClose: () => void
}

/** 批量删除：含共享账本时拦截 */
export default function LedgerBatchSharedWarnModal({ open, onClose }: Props) {
  return (
    <CenterModal open={open} title="无法批量删除" onClose={onClose} showFooter={false}>
      <div className="space-y-4 px-5 pb-5 pt-1">
        <p className="text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          所选账本中包含共享账本。为保证数据安全，请单独进入账本进行解散或退出操作。
        </p>
        <button
          type="button"
          className="min-h-10 w-full text-sm font-light text-[#9ca3af]"
          onClick={onClose}
        >
          知道了
        </button>
      </div>
    </CenterModal>
  )
}
