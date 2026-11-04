import CenterModal from '@/components/ui/CenterModal'

type Props = {
  open: boolean
  busy: boolean
  name: string
  onNameChange: (value: string) => void
  onClose: () => void
  onConfirm: () => void
}

/** 新建账本 */
export default function LedgerCreateModal({
  open,
  busy,
  name,
  onNameChange,
  onClose,
  onConfirm,
}: Props) {
  return (
    <CenterModal
      open={open}
      title="新建账本"
      onClose={() => {
        if (busy) return
        onClose()
      }}
      onConfirm={onConfirm}
      confirmLabel="创建"
      cancelLabel="取消"
      confirmDisabled={busy}
    >
      <div className="px-5 pb-2 pt-1">
        <input
          className="h-11 w-full rounded-lg border border-[#d4d4cf]/80 bg-[#fafaf8] px-3 text-sm font-light text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400/40"
          placeholder="账本名称"
          maxLength={32}
          value={name}
          autoFocus
          onChange={(event) => onNameChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            onConfirm()
          }}
        />
      </div>
    </CenterModal>
  )
}
