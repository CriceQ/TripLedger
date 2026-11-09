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

/** 库内无有效自定义名（空或占位「未命名账本」） */
export function isUnsetLedgerName(name?: string | null): boolean {
  const n = String(name ?? '').trim()
  return !n || n === '未命名账本'
}

/**
 * @description
 * 卡片/弹窗展示名：已有自定义名则原样；否则群主看「我的账本」，成员看「{群主昵称}的账本」。
 * @param space 账本（至少含 name / owner 信息）
 * @param selfUserId 当前登录用户
 */
export function ledgerDisplayTitle(
  space: {
    name?: string | null
    ownerId?: string | null
    ownerName?: string | null
    isOwner?: boolean
  },
  selfUserId: string,
): string {
  const raw = String(space.name ?? '').trim()
  if (!isUnsetLedgerName(raw)) return raw

  const self = selfUserId.trim()
  const ownerId = String(space.ownerId ?? '').trim()
  const amOwner =
    space.isOwner === true || (Boolean(self) && Boolean(ownerId) && ownerId === self)
  if (amOwner) return '我的账本'

  const ownerName = String(space.ownerName ?? '').trim()
  if (ownerName) return `${ownerName}的账本`
  return '未命名账本'
}

/** Toast/弹窗标题：与卡片同一套动态命名 */
export function labelOf(space: SpaceInfo | LedgerRow, selfUserId = '') {
  return ledgerDisplayTitle(space, selfUserId)
}

/**
 * @description 批量删除前判定：多人或不属于自己（非群主）视为共享，禁止批量硬删
 */
export function isSharedLedger(space: LedgerRow): boolean {
  return space.memberCount > 1 || !space.isOwner
}

/**
 * @description 共享账本旁的群主角标文案；单人账本或自己是群主返回 null（不展示）
 * @param space 列表行
 * @param selfUserId 当前登录用户
 */
export function ownerBadgeText(space: LedgerRow, selfUserId: string): string | null {
  if (space.memberCount <= 1) return null
  const ownerId = String(space.ownerId ?? '').trim()
  if (ownerId && ownerId === selfUserId) return null
  const name = String(space.ownerName ?? '').trim()
  if (name) return `群主: ${name}`
  return '群主: 未知'
}

export function dangerLabel(space: LedgerRow): string {
  if (!space.isOwner) return '退出该账本'
  return space.memberCount <= 1 ? '删除账本' : '解散账本'
}

export function dangerTitle(space: LedgerRow, selfUserId = ''): string {
  const name = labelOf(space, selfUserId)
  if (!space.isOwner) return `确认退出「${name}」吗？`
  if (space.memberCount <= 1) return `确认删除「${name}」吗？`
  return `确认解散「${name}」吗？`
}

export function dangerBody(space: LedgerRow): string {
  if (!space.isOwner) return '退出后将不再看到该账本的账单与成员'
  if (space.memberCount <= 1) return '将删除该账本内全部账单数据，且不可恢复'
  return `该账本已分享给 ${space.memberCount} 人，解散将清空所有人的数据，是否继续？`
}
