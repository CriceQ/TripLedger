/**
 * @file 账本列表卡片（切换 / 长按多选 / 更多操作）
 * @description 微质感名片：柔阴影、选中淡蓝环、印章头像、清晰字阶。
 */
import { useLongPress } from '@/hooks/useLongPress'
import type { LedgerRow } from '@/components/business/ledger/types'

function firstChar(name: string): string {
  return Array.from(name.trim())[0] || '?'
}

function MoreIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="currentColor"
    >
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  )
}

function CheckBox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
        checked
          ? 'border-[#4a5568] bg-[#4a5568] text-white'
          : 'border-[#d4d4cf] bg-white text-transparent'
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5}>
        <path d="M5.5 12.5 10 17l8.5-9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

/** 统一中性印章头像：未选暖白渐变+细边，选中深灰 */
function LedgerAvatar({ name, active }: { name: string; active: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-medium ${
        active
          ? 'border border-[#4a5568] bg-[#4a5568] text-white'
          : 'border border-gray-200 bg-gradient-to-br from-white to-gray-50 text-[#4a5568]'
      }`}
    >
      {firstChar(name)}
    </span>
  )
}

/**
 * @description 副文案：人数 / 笔数 / 可选群主，单行截断
 */
function LedgerMeta({
  space,
  selfUserId,
}: {
  space: LedgerRow
  selfUserId: string
}) {
  const countPart =
    space.memberCount <= 1
      ? `仅自己 · ${space.expenseCount}笔账单`
      : `${space.memberCount}人共享 · ${space.expenseCount}笔账单`

  let ownerPart = ''
  if (space.memberCount > 1) {
    const ownerId = String(space.ownerId ?? '').trim()
    if (ownerId && ownerId === selfUserId) {
      ownerPart = '群主：我'
    } else {
      const name = String(space.ownerName ?? '').trim()
      if (name) ownerPart = `群主：${name}`
    }
  }

  return (
    <p className="mt-1 truncate text-xs font-light leading-snug text-[#94a3b8]">
      {countPart}
      {ownerPart ? ` · ${ownerPart}` : ''}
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

/**
 * @description 单本账本卡片：单击切换 / 长按进多选 / 「…」打开操作面板
 */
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
  const title = String(space.name ?? '').trim() || '未命名账本'

  const shellClass = [
    'flex items-center gap-1 rounded-2xl px-3.5 py-4 select-none',
    'shadow-[0_4px_16px_rgba(0,0,0,0.02)] transition-all duration-200 active:scale-[0.98]',
    isCurrent && !selectMode
      ? 'border border-[#cbd5e1] bg-[#f8fafc] ring-1 ring-[#94a3b8]/30 active:bg-[#f1f5f9]'
      : checked
        ? 'border border-transparent bg-[#f7f8fa]'
        : 'border border-transparent bg-[#fdfdfc] active:bg-[#fafaf8]',
  ].join(' ')

  const titleBlock = (
    <div className="min-w-0 flex-1 pl-1.5">
      <p className="truncate text-[17px] font-medium leading-snug text-[#1e293b]">
        {title}
      </p>
      <LedgerMeta space={space} selfUserId={selfUserId} />
    </div>
  )

  const inUseLabel = (
    <span className="shrink-0 rounded-full bg-[#eef2f7] px-2 py-0.5 text-xs font-medium text-[#4a5568]">
      使用中
    </span>
  )

  const rightCluster = !selectMode ? (
    <div className="flex shrink-0 items-center gap-1.5 self-center pl-1">
      {isCurrent ? inUseLabel : null}
      <button
        type="button"
        aria-label={`${title} 更多操作`}
        className="flex items-center justify-center rounded-full p-2 text-[#94a3b8] transition-colors active:bg-black/5"
        onClick={(event) => {
          event.stopPropagation()
          if (longPress.suppressClickAfterLongPress(event)) return
          onMore()
        }}
      >
        <MoreIcon />
      </button>
    </div>
  ) : isCurrent ? (
    <span className="shrink-0 self-center pl-2">{inUseLabel}</span>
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
      {rightCluster}
    </div>
  )
}
