/**
 * @file 账本列表卡片（切换 / 长按多选 / 更多操作）
 * @description
 * 微质感名片；名称旁挂「日常/旅行」类型胶囊，共享与使用中胶囊单行并列。
 * 头像底色随账本类型分色，一眼可归类。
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
import type { SpaceType } from '@/types'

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
    <p className="mt-1 break-words text-xs font-light leading-snug text-ink-soft">
      {parts.join('  ·  ')}
    </p>
  )
}

/** 标签统一高度，避免彩色 / 描边 / 深色三种风格错位 */
const BADGE_BASE =
  'inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[10px] font-medium leading-none'

/** 账本类型：彩色实心主色，与共享态视觉隔离 */
function SpaceTypeBadge({ spaceType }: { spaceType: SpaceType }) {
  const daily = spaceType === 'daily'
  return (
    <span
      className={`${BADGE_BASE} ${
        daily ? 'bg-orange-50 text-amber-600' : 'bg-sky-50 text-sky-600'
      }`}
    >
      {daily ? '日常' : '旅行'}
    </span>
  )
}

/** 共享态：细灰描边中性色，绝不与类型胶囊撞色 */
function ShareStatusBadge({ shared }: { shared: boolean }) {
  return (
    <span
      className={`${BADGE_BASE} border border-slate-300 bg-transparent text-slate-500`}
    >
      {shared ? '共享' : '仅自己'}
    </span>
  )
}

/** 使用中：最深高亮，一眼定位当前账本 */
function ActiveBadge() {
  return (
    <span className={`${BADGE_BASE} bg-slate-600 text-white`}>使用中</span>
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
  const spaceType: SpaceType =
    space.spaceType === 'daily' ? 'daily' : 'travel'

  const shellClass = [
    'flex items-center gap-0.5 rounded-2xl px-3.5 py-4 select-none',
    'shadow-[0_4px_16px_rgba(0,0,0,0.02)] transition-all duration-200 active:scale-[0.98]',
    isCurrent && !selectMode
      ? 'border border-mute/40 bg-paper ring-1 ring-mute/30 active:bg-line-soft'
      : checked
        ? 'border border-transparent bg-line-soft'
        : 'border border-transparent bg-paper active:bg-paper',
  ].join(' ')

  // 名称可截断；类型 / 共享·仅自己 / 使用中 单行 shrink-0，避免折行挤压
  const titleBlock = (
    <div className="min-w-0 flex-1 pl-1.5">
      <div className="flex min-w-0 flex-nowrap items-center gap-1.5">
        <p className="min-w-0 truncate text-base font-medium leading-snug text-ink-deep">
          {title}
        </p>
        <SpaceTypeBadge spaceType={spaceType} />
        <ShareStatusBadge shared={shared} />
        {isCurrent ? <ActiveBadge /> : null}
      </div>
      <LedgerMeta space={space} selfUserId={selfUserId} />
    </div>
  )

  const moreButton = !selectMode ? (
    <button
      type="button"
      aria-label={`${title} 更多操作`}
      className="ml-0.5 flex shrink-0 items-center justify-center self-start rounded-full p-1.5 text-mute transition-colors active:bg-black/5"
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
          <LedgerAvatar name={title} active={isCurrent} spaceType={spaceType} />
          {titleBlock}
        </button>
      )}
      {moreButton}
    </div>
  )
}
