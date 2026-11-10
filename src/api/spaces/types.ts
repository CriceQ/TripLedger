/**
 * @file 账本相关前端类型
 */
import type { SpaceType } from '@/types'

/**
 * 前端使用的账本摘要：来自「我的 space_members 行 + expand.space(+owner)」
 */
export type SpaceInfo = {
  id: string
  name: string
  inviteCode: string
  inviteExpires: string
  /** 当前用户在该账本下的 space_members 记录 id（邀请码写在这行上） */
  memberId: string
  /** spaces.owner 用户 id（群主） */
  ownerId: string
  /** 群主展示名（expand）；未知时为空串，由 UI 显示「未知」 */
  ownerName: string
  /** 旅行 / 日常；旧数据缺省 travel */
  spaceType: SpaceType
}

/** 成员列表 UI 用的轻量结构 */
export type SpaceMemberInfo = {
  id: string
  userId: string
  name: string
  email: string
  letter: string
  created: string
  isOwner: boolean
}
