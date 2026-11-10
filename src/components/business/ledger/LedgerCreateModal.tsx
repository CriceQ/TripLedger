import CenterModal from '@/components/ui/CenterModal'
import SegmentedControl from '@/components/ui/SegmentedControl'
import type { SpaceType } from '@/types'

const SPACE_TYPE_OPTIONS = [
  { value: 'travel' as const, label: '旅行账本' },
  { value: 'daily' as const, label: '日常账本' },
]

type Props = {
  open: boolean
  busy: boolean
  name: string
  spaceType: SpaceType
  onNameChange: (value: string) => void
  onSpaceTypeChange: (value: SpaceType) => void
  onClose: () => void
  onConfirm: () => void
}

/** 新建账本：先选旅行/日常，再填名称 */
export default function LedgerCreateModal({
  open,
  busy,
  name,
  spaceType,
  onNameChange,
  onSpaceTypeChange,
  onClose,
  onConfirm,
}: Props) {
  const placeholder =
    spaceType === 'daily' ? '如：我的小金库' : '如：京都赏枫'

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
      <div className="flex flex-col gap-3 px-5 pb-2 pt-1">
        <SegmentedControl
          ariaLabel="账本类型"
          options={SPACE_TYPE_OPTIONS}
          value={spaceType}
          onChange={onSpaceTypeChange}
          disabled={busy}
        />
        <input
          className="h-11 w-full rounded-lg border border-[#d4d4cf]/80 bg-[#fafaf8] px-3 text-sm font-light text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400/40"
          placeholder={placeholder}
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
