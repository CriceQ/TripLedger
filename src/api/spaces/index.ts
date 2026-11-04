/**
 * @file 账本 API 子模块统一出口
 */
export type { SpaceInfo, SpaceMemberInfo } from '@/api/spaces/types'
export {
  loadSavedSpaceId,
  saveCurrentSpaceId,
  spaceNameFromUser,
  displaySpaceLabel,
  isNoiseSpaceName,
  isPersonalSpaceName,
} from './labels'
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
} from './members'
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
} from './lifecycle'
