/**
 * @file 账本（spaces）与成员（space_members）全部网络逻辑入口
 * @description
 * 实现已拆至 `./spaces/*`。本文件仅 re-export，保证全仓库旧 import 路径
 *（如 `from '../api/spaces'`）继续可用。业务分支、文案未改动。
 */
export type { SpaceInfo, SpaceMemberInfo } from '@/api/spaces/types'
export {
  loadSavedSpaceId,
  saveCurrentSpaceId,
  spaceNameFromUser,
  displaySpaceLabel,
  isNoiseSpaceName,
  isPersonalSpaceName,
} from './spaces/labels'
export {
  INVITE_TTL_SECONDS,
  randomInviteCode,
  listUserSpaces,
  resolveSpaceOwnerId,
  removeSpaceMember,
  countSpaceMembers,
  countSpaceExpenses,
  listSpaceMembers,
  countSpaceMembersFast,
  refreshInviteCode,
  joinSpaceByInviteCode,
} from './spaces/members'
export {
  reclaimPersonalSpaces,
  leaveSpace,
  createSpace,
  ensureDefaultSpace,
  renameSpace,
  transferSpaceOwnership,
  countOwnedSpaces,
  dissolveSpace,
  batchDissolvePrivateSpaces,
  ensureUserSpaces,
} from './spaces/lifecycle'
