/**
 * @file 账本列表页共享类型与纯函数
 */
import type { SpaceInfo } from '@/api/spaces'

/** 列表行：SpaceInfo + 卡片所需统计与权限 */
export type LedgerRow = SpaceInfo & {
  memberCount: number
  expenseCount: number
  isOwner: boolean
}

/** Toast/弹窗标题用：只读库内 name */
export function labelOf(space: SpaceInfo | LedgerRow) {
  return String(space.name ?? '').trim() || '未命名账本'
}

/**
 * @description 批量删除前判定：多人或不属于自己（非群主）视为共享，禁止批量硬删
 */
export function isSharedLedger(space: LedgerRow): boolean {
  return space.memberCount > 1 || !space.isOwner
}

/**
 * @description 共享账本旁的群主角标文案；单人账本返回 null（不展示）
 * @param space 列表行
 * @param selfUserId 当前登录用户，用于显示「群主：我」
 */
export function ownerBadgeText(space: LedgerRow, selfUserId: string): string | null {
  if (space.memberCount <= 1) return null
  const ownerId = String(space.ownerId ?? '').trim()
  if (ownerId && ownerId === selfUserId) return '（群主：我）'
  const name = String(space.ownerName ?? '').trim()
  if (name) return `（群主：${name}）`
  return '（群主：未知）'
}

export function dangerLabel(space: LedgerRow): string {
  if (!space.isOwner) return '退出该账本'
  return space.memberCount <= 1 ? '删除账本' : '解散账本'
}

export function dangerTitle(space: LedgerRow): string {
  const name = labelOf(space)
  if (!space.isOwner) return `确认退出「${name}」吗？`
  if (space.memberCount <= 1) return `确认删除「${name}」吗？`
  return `确认解散「${name}」吗？`
}

export function dangerBody(space: LedgerRow): string {
  if (!space.isOwner) return '退出后将不再看到该账本的账单与成员'
  if (space.memberCount <= 1) return '将删除该账本内全部账单数据，且不可恢复'
  return `该账本已分享给 ${space.memberCount} 人，解散将清空所有人的数据，是否继续？`
}
