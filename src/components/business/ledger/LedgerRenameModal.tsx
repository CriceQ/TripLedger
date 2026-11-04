import type { RefObject } from 'react'
import CenterModal from '@/components/ui/CenterModal'

type Props = {
  open: boolean
  busy: boolean
  name: string
  inputRef: RefObject<HTMLInputElement | null>
  onNameChange: (value: string) => void
  onClose: () => void
  onConfirm: () => void
}

/** 修改账本名称（群主） */
export default function LedgerRenameModal({
  open,
  busy,
  name,
  inputRef,
  onNameChange,
  onClose,
  onConfirm,
}: Props) {
  return (
    <CenterModal
      open={open}
      title="修改账本名称"
      onClose={() => {
        if (busy) return
        onClose()
      }}
      onConfirm={onConfirm}
      confirmLabel="保存"
      cancelLabel="取消"
      confirmDisabled={busy}
    >
      <div className="px-5 pb-2 pt-1">
        <input
          ref={inputRef}
          className="h-11 w-full rounded-lg border border-[#d4d4cf]/80 bg-white px-3 text-sm font-light text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400/40"
          placeholder="账本名称"
          maxLength={32}
          value={name}
          disabled={busy}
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
