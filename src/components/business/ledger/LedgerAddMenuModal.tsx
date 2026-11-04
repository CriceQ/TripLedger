import CenterModal from '@/components/ui/CenterModal'

type Props = {
  open: boolean
  onClose: () => void
  onCreate: () => void
  onJoin: () => void
}

/** 右上角 + ：新建 / 加入 */
export default function LedgerAddMenuModal({ open, onClose, onCreate, onJoin }: Props) {
  return (
    <CenterModal open={open} title="账本" onClose={onClose} showFooter={false}>
      <div className="px-2 pb-3 pt-1">
        <button
          type="button"
          className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
          onClick={onCreate}
        >
          新建账本
        </button>
        <button
          type="button"
          className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
          onClick={onJoin}
        >
          通过邀请码加入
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
