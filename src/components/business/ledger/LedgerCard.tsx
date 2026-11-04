/**
 * @file 账本列表卡片（切换 / 长按多选 / 更多操作）
 */
import { useLongPress } from '@/hooks/useLongPress'
import type { LedgerRow } from '@/components/business/ledger/types'
import { ownerBadgeText } from '@/components/business/ledger/types'

/** 「…」更多按钮图标 */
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

/**
 * @description 成员数标签：1 人「仅自己」；多人「共享 · X人」
 * @param props.memberCount 成员数
 */
function MemberBadge({ memberCount }: { memberCount: number }) {
  if (memberCount <= 1) {
    return (
      <span className="inline-flex rounded-full bg-[#f0f0ee] px-2 py-0.5 text-[10px] font-light text-[#b0b8c4]">
        仅自己
      </span>
    )
  }
  return (
    <span className="inline-flex rounded-full bg-[#e8f4fc] px-2 py-0.5 text-[10px] font-light text-[#6b9bb8]">
      共享 · {memberCount}人
    </span>
  )
}

/** 多选模式下的圆形勾选指示（非原生 checkbox，便于统一日系样式） */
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

/**
 * @description 卡片主标题：强制 `space.name` + 可选群主淡灰角标（同行排列）
 * @param props.space 列表行数据
 * @param props.selfUserId 当前用户，用于「群主：我」
 * @param props.emphasize 当前账本时略加深字色
 */
function LedgerTitle({
  space,
  selfUserId,
  emphasize,
}: {
  space: LedgerRow
  selfUserId: string
  emphasize?: boolean
}) {
  const title = String(space.name ?? '').trim() || '未命名账本'
  const ownerText = ownerBadgeText(space, selfUserId)
  return (
    <div className="flex min-w-0 items-baseline gap-x-1.5 overflow-hidden">
      <p
        className={`min-w-0 truncate text-base font-light ${
          emphasize ? 'text-[#374151]' : 'text-[#4a5568]'
        }`}
      >
        {title}
      </p>
      {ownerText ? (
        <span className="max-w-[42%] shrink-0 truncate text-xs font-light text-[#b0b8c4]">
          {ownerText}
        </span>
      ) : null}
    </div>
  )
}

/** 右侧固定标签区：人数 +「当前」，不参与左侧标题换行，避免刷新时互相挤占 */
function LedgerMetaBadges({
  memberCount,
  isCurrent,
}: {
  memberCount: number
  isCurrent: boolean
}) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <MemberBadge memberCount={memberCount} />
      {isCurrent ? (
        <span className="rounded-md bg-[#4a5568] px-2 py-0.5 text-[10px] font-light text-white">
          当前
        </span>
      ) : null}
    </div>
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
  // fireOnRelease:false → 阈值触发；随后 click 需 suppress，否则会误 activate
  const longPress = useLongPress(onEnterSelect, !selectMode, { fireOnRelease: false })
  const title = String(space.name ?? '').trim() || '未命名账本'

  return (
    <div
      className={`flex items-center gap-2 rounded-2xl px-4 py-3.5 select-none transition-all duration-200 active:scale-[0.98] ${
        isCurrent && !selectMode
          ? 'border-2 border-[#64b5f6]/50 bg-[#f0f8ff] active:bg-[#e8f3fc]'
          : checked
            ? 'border-2 border-[#4a5568]/35 bg-[#f7f8fa]'
            : 'border border-[#d4d4cf]/60 bg-white active:bg-[#fafaf8]'
      }`}
      onPointerDown={longPress.onPointerDown}
      onPointerUp={longPress.onPointerUp}
      onPointerLeave={longPress.onPointerLeave}
      onPointerCancel={longPress.onPointerCancel}
    >
      {selectMode ? (
        <button
          type="button"
          className="flex min-h-[3.25rem] min-w-0 flex-1 items-center gap-3 py-0.5 text-left transition-opacity active:opacity-70"
          onClick={() => {
            if (longPress.suppressClickAfterLongPress()) return
            onToggleSelect()
          }}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center">
            <CheckBox checked={checked} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <div className="min-w-0 flex-1">
                <LedgerTitle space={space} selfUserId={selfUserId} />
              </div>
              <LedgerMetaBadges
                memberCount={space.memberCount}
                isCurrent={isCurrent}
              />
            </div>
            <p className="mt-1 text-[11px] font-light text-[#9ca3af]">
              {space.expenseCount} 笔账单
            </p>
          </div>
        </button>
      ) : (
        <>
          <button
            type="button"
            className="min-w-0 flex-1 cursor-pointer text-left"
            onClick={() => {
              if (longPress.suppressClickAfterLongPress()) return
              onActivate()
            }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <div className="min-w-0 flex-1">
                <LedgerTitle
                  space={space}
                  selfUserId={selfUserId}
                  emphasize={isCurrent}
                />
              </div>
              <LedgerMetaBadges
                memberCount={space.memberCount}
                isCurrent={isCurrent}
              />
            </div>
            <p className="mt-1 text-[11px] font-light text-[#9ca3af]">
              {space.expenseCount} 笔账单
            </p>
          </button>
          <button
            type="button"
            aria-label={`${title} 更多操作`}
            className={`flex h-9 w-9 shrink-0 items-center justify-center transition-opacity active:opacity-60 ${
              isCurrent ? 'text-[#7aa8c9]' : 'text-[#c4c4c0]'
            }`}
            onClick={(event) => {
              event.stopPropagation()
              if (longPress.suppressClickAfterLongPress(event)) return
              onMore()
            }}
          >
            <MoreIcon />
          </button>
        </>
      )}
    </div>
  )
}
