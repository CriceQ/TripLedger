/**
 * @file 账本列表卡片（切换 / 长按多选 / 更多操作）
 * @description 微质感名片；空名按群主关系动态展示，共享账本带浅蓝「共享」胶囊。
 */
import { useLongPress } from '@/hooks/useLongPress'
import {
  CheckBox,
  LedgerAvatar,
  MoreIcon,
} from '@/components/business/ledger/LedgerCardParts'
import {
  ledgerDisplayTitle,
  type LedgerRow,
} from '@/components/business/ledger/types'

/** 副文案：笔数；共享且非自己群主时补群主名（人数由「共享」胶囊表达） */
function LedgerMeta({
  space,
  selfUserId,
}: {
  space: LedgerRow
  selfUserId: string
}) {
  const parts = [`${space.expenseCount}笔账单`]
  if (space.memberCount > 1) {
    const ownerId = String(space.ownerId ?? '').trim()
    if (!(ownerId && ownerId === selfUserId)) {
      const name = String(space.ownerName ?? '').trim()
      parts.push(name ? `群主: ${name}` : '群主: 未知')
    }
  }
  return (
    <p className="mt-1 break-words text-xs font-light leading-snug text-[#64748b]">
      {parts.join('  ·  ')}
    </p>
  )
}

type LedgerCardProps = {
  space: LedgerRow
  selfUserId: string
  isCurrent: boolean
  selectMode: boolean
  checked: boolean
  onActivate: () => void
  onMore: () => void
  onEnterSelect: () => void
  onToggleSelect: () => void
}

/** 单本账本卡片：单击切换 / 长按进多选 / 「…」打开操作面板 */
export default function LedgerCard({
  space,
  selfUserId,
  isCurrent,
  selectMode,
  checked,
  onActivate,
  onMore,
  onEnterSelect,
  onToggleSelect,
}: LedgerCardProps) {
  const longPress = useLongPress(onEnterSelect, !selectMode, { fireOnRelease: false })
  const title = ledgerDisplayTitle(space, selfUserId)
  const shared = space.memberCount > 1

  const shellClass = [
    'flex items-center gap-0.5 rounded-2xl px-3.5 py-4 select-none',
    'shadow-[0_4px_16px_rgba(0,0,0,0.02)] transition-all duration-200 active:scale-[0.98]',
    isCurrent && !selectMode
      ? 'border border-[#cbd5e1] bg-[#f8fafc] ring-1 ring-[#94a3b8]/30 active:bg-[#f1f5f9]'
      : checked
        ? 'border border-transparent bg-[#f7f8fa]'
        : 'border border-transparent bg-[#fdfdfc] active:bg-[#fafaf8]',
  ].join(' ')

  const titleBlock = (
    <div className="min-w-0 flex-1 pl-1.5">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <p className="min-w-0 max-w-full truncate text-[17px] font-medium leading-snug text-[#1e293b]">
          {title}
        </p>
        {shared ? (
          <span className="shrink-0 rounded-full bg-[#e8f1fb] px-2 py-0.5 text-[11px] font-medium leading-none text-[#3b82c4]">
            共享
          </span>
        ) : null}
        {isCurrent ? (
          <span className="shrink-0 rounded-full bg-[#eef2f7] px-2 py-0.5 text-[11px] font-medium leading-none text-[#4a5568]">
            使用中
          </span>
        ) : null}
      </div>
      <LedgerMeta space={space} selfUserId={selfUserId} />
    </div>
  )

  const moreButton = !selectMode ? (
    <button
      type="button"
      aria-label={`${title} 更多操作`}
      className="ml-0.5 flex shrink-0 items-center justify-center self-start rounded-full p-1.5 text-[#94a3b8] transition-colors active:bg-black/5"
      onPointerDown={(event) => {
        // 避免冒泡到卡片长按：下拉刷新后残留抑制会吞掉「…」的第一次点击
        event.stopPropagation()
      }}
      onPointerUp={(event) => event.stopPropagation()}
      onPointerCancel={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        onMore()
      }}
    >
      <MoreIcon />
    </button>
  ) : null

  return (
    <div
      data-suppress-text-copy=""
      className={shellClass}
      onPointerDown={longPress.onPointerDown}
      onPointerMove={longPress.onPointerMove}
      onPointerUp={longPress.onPointerUp}
      onPointerLeave={longPress.onPointerLeave}
      onPointerCancel={longPress.onPointerCancel}
    >
      {selectMode ? (
        <button
          type="button"
          className="flex min-h-[3.25rem] min-w-0 flex-1 items-center gap-2.5 py-0.5 text-left transition-opacity active:opacity-70"
          onClick={() => {
            if (longPress.suppressClickAfterLongPress()) return
            onToggleSelect()
          }}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center">
            <CheckBox checked={checked} />
          </span>
          {titleBlock}
        </button>
      ) : (
        <button
          type="button"
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
          onClick={() => {
            if (longPress.suppressClickAfterLongPress()) return
            onActivate()
          }}
        >
          <LedgerAvatar name={title} active={isCurrent} />
          {titleBlock}
        </button>
      )}
      {moreButton}
    </div>
  )
}
