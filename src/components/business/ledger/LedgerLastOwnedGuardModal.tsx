import CenterModal from '@/components/ui/CenterModal'

type Props = {
  open: boolean
  kind: 'danger' | 'transfer'
  onClose: () => void
  onCreate: () => void
}

/** 唯一自有账本保护 */
export default function LedgerLastOwnedGuardModal({ open, kind, onClose, onCreate }: Props) {
  return (
    <CenterModal
      open={open}
      title={kind === 'transfer' ? '无法转让' : '无法删除/解散'}
      onClose={onClose}
      showFooter={false}
    >
      <div className="space-y-4 px-5 pb-5 pt-1">
        <p className="text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          {kind === 'transfer'
            ? '你至少需要保留一个由自己创建的账本，无法转让唯一账本。请先新建一个账本。'
            : '你至少需要保留一个由自己创建的账本。请先新建一个账本，再对本账本进行操作。'}
        </p>
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-center rounded-xl border border-[#4a5568]/20 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
          onClick={onCreate}
        >
          去新建账本
        </button>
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
