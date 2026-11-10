/**
 * @file 账本成员列表、计数、邀请加入、移出
 */
import type { RecordModel } from 'pocketbase'
import { pb } from '@/api/pocketbase'
import { isNoiseSpaceName } from '@/api/spaces/labels'
import type { SpaceInfo, SpaceMemberInfo } from '@/api/spaces/types'
import type { SpaceType } from '@/types'
import { SPACE_TYPES } from '@/types'

/** @description 解析 spaces.spaceType；非法 / 空 → travel */
export function normalizeSpaceType(raw: unknown): SpaceType {
  const value = String(raw ?? '').trim()
  return (SPACE_TYPES as readonly string[]).includes(value)
    ? (value as SpaceType)
    : 'travel'
}

/**
 * 邀请码有效期（秒）。与邀请弹窗倒计时保持一致；过短易体验差，过长有被转发滥用风险。
 */
export const INVITE_TTL_SECONDS = 60
/** 邀请码有效期毫秒，供 Date 计算 */
const INVITE_TTL_MS = INVITE_TTL_SECONDS * 1000

/**
 * @description 生成 6 位数字邀请码（100000–999999），与加入校验 /^\d{6}$/ 对齐
 * @returns 六位数字字符串
 */
export function randomInviteCode(): string {
  // 100000 + [0,900000) → 闭区间约 100000–999999，保证恒为 6 位
  return String(Math.floor(100000 + Math.random() * 900000))
}

/**
 * @description 从 spaces 记录解析 owner 字段（可能是 expand 对象或纯 id 字符串）
 * @param expanded spaces 记录或 expand.space
 * @returns owner 用户 id，未知则空串
 */
function ownerIdFromSpace(expanded: RecordModel | undefined): string {
  if (!expanded) return ''
  const raw = expanded.owner
  if (typeof raw === 'object' && raw && 'id' in raw) {
    return String((raw as { id?: string }).id ?? '').trim()
  }
  return String(raw ?? '').trim()
}

/**
 * @description 解析群主展示名：优先 expand.owner.name，其次邮箱前缀，再尝试 owner 对象上的 name
 * @param expanded spaces 记录（可含 expand.owner）
 * @returns 展示名或空串
 */
function ownerNameFromSpace(expanded: RecordModel | undefined): string {
  if (!expanded) return ''
  const ownerExpand = expanded.expand?.owner as RecordModel | undefined
  if (ownerExpand && typeof ownerExpand === 'object') {
    const name = String(ownerExpand.name ?? '').trim()
    if (name) return name
    const email = String(ownerExpand.email ?? '').trim()
    // 无昵称时用邮箱本地部分，避免共享账本群主标识完全空白
    if (email) return email.split('@')[0] || ''
  }
  const raw = expanded.owner
  if (typeof raw === 'object' && raw && 'name' in raw) {
    return String((raw as { name?: string }).name ?? '').trim()
  }
  return ''
}

/**
 * @description 将一条 space_members（已 expand space）转为 SpaceInfo；缺 space 则丢弃
 * @param member space_members 记录
 * @returns SpaceInfo 或 null
 */
function toSpaceInfo(member: RecordModel): SpaceInfo | null {
  const spaceId = String(
    (typeof member.expand?.space === 'object' && member.expand.space
      ? (member.expand.space as RecordModel).id
      : member.space) ?? '',
  ).trim()
  if (!spaceId) return null
  const expanded = member.expand?.space as RecordModel | undefined
  // 标题只信 DB：禁止在这里发明「xx的账本」
  const name = String(expanded?.name ?? '未命名账本').trim() || '未命名账本'
  return {
    id: spaceId,
    name,
    inviteCode: String(member.invite_code ?? '').trim(),
    inviteExpires: String(member.invite_expires ?? '').trim(),
    memberId: member.id,
    ownerId: ownerIdFromSpace(expanded),
    ownerName: ownerNameFromSpace(expanded),
    spaceType: normalizeSpaceType(expanded?.spaceType),
  }
}

/**
 * @description
 * 列出当前用户加入的全部账本。必须 expand space 与 space.owner，
 * 列表才能同时拿到真实 name 与群主展示名。
 * @param userId 当前用户 id
 * @returns 过滤噪声名后的 SpaceInfo[]
 * @throws PB 权限/网络错误
 */
export async function listUserSpaces(userId: string): Promise<SpaceInfo[]> {
  // 不收窄 fields：过严的 expand.space.* 字段过滤会导致 name 丢失，UI 落成「未命名账本」
  // 注意：若 spaces 尚未有 owner 字段，请求 expand=space.owner 会让 PB 静默丢掉全部 expand。
  let members = await pb.collection('space_members').getFullList({
    filter: `user = "${userId}"`,
    expand: 'space,space.owner',
    requestKey: `user-spaces:${userId}`,
  })
  const expandBroken = members.some(
    (member) => !member.expand?.space && String(member.space ?? '').trim(),
  )
  if (expandBroken) {
    members = await pb.collection('space_members').getFullList({
      filter: `user = "${userId}"`,
      expand: 'space',
      requestKey: `user-spaces-no-owner:${userId}`,
    })
  }
  return members
    .map(toSpaceInfo)
    .filter((item): item is SpaceInfo => item !== null)
    .filter((item) => !isNoiseSpaceName(item.name))
}

/**
 * @description
 * 解析账本群主 id：先读 spaces.owner；字段空时回退到最早加入的成员（历史数据兼容）。
 * @param spaceId 账本 id
 * @returns 群主 user id，失败则空串
 */
export async function resolveSpaceOwnerId(spaceId: string): Promise<string> {
  const id = spaceId.trim()
  if (!id) return ''
  try {
    const space = await pb.collection('spaces').getOne(id, {
      fields: 'id,owner',
      requestKey: `space-owner:${id}`,
    })
    const fromField = ownerIdFromSpace(space)
    if (fromField) return fromField
  } catch {
    // getOne 失败则走成员回退
  }
  const members = await pb.collection('space_members').getFullList({
    filter: `space = "${id}"`,
    sort: 'created',
    fields: 'id,user',
    requestKey: `space-owner-fallback:${id}`,
  })
  return String(members[0]?.user ?? '').trim()
}

/**
 * @description 群主移出其他成员（不能移自己或群主）
 * @param spaceId 账本 id
 * @param actorUserId 操作者（必须为群主）
 * @param targetUserId 被移出者
 * @throws 权限或记录不存在
 */
export async function removeSpaceMember(
  spaceId: string,
  actorUserId: string,
  targetUserId: string,
): Promise<void> {
  const sid = spaceId.trim()
  const actor = actorUserId.trim()
  const target = targetUserId.trim()
  if (!sid || !actor || !target) throw new Error('参数无效')
  if (actor === target) throw new Error('不能移出自己')

  const ownerId = await resolveSpaceOwnerId(sid)
  if (!ownerId || ownerId !== actor) {
    throw new Error('只有群主可以移出成员')
  }
  if (target === ownerId) {
    throw new Error('不能移出群主')
  }

  let membershipId = ''
  try {
    const row = await pb.collection('space_members').getFirstListItem(
      `space = "${sid}" && user = "${target}"`,
      { fields: 'id', requestKey: `remove-member:${sid}:${target}` },
    )
    membershipId = String(row.id ?? '').trim()
  } catch {
    throw new Error('未找到该成员记录')
  }
  if (!membershipId) throw new Error('成员记录无效')

  try {
    await pb.collection('space_members').delete(membershipId)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? '删除失败')
    throw new Error(`移出失败：${message}`)
  }
}

/**
 * @description 统计账本成员数（拉全量 id；适合小群）
 * @param spaceId 账本 id
 * @returns 成员数量；空 id 为 0
 */
export async function countSpaceMembers(spaceId: string): Promise<number> {
  const id = spaceId.trim()
  if (!id) return 0
  const members = await pb.collection('space_members').getFullList({
    filter: `space = "${id}"`,
    fields: 'id',
  })
  return members.length
}

/**
 * @description 用 getList(1,1).totalItems 统计账单数，避免拉全量
 * @param spaceId 账本 id
 * @returns 账单条数；失败返回 0（列表卡片仍可渲染）
 */
export async function countSpaceExpenses(spaceId: string): Promise<number> {
  const id = spaceId.trim()
  if (!id) return 0
  try {
    const page = await pb.collection('expenses').getList(1, 1, {
      filter: `space = "${id}"`,
      fields: 'id',
      requestKey: `space-expense-count:${id}`,
    })
    return page.totalItems
  } catch {
    // 计数失败不阻断账本列表：显示 0 笔即可
    return 0
  }
}

/**
 * @description 拉取账本全部成员（expand user）；群主标记优先用 knownOwnerId，减少额外请求
 * @param spaceId 账本 id
 * @param knownOwnerId 已知群主 id（可选）
 * @returns SpaceMemberInfo[]；空 spaceId 返回 []
 * @throws PB 列表失败
 */
export async function listSpaceMembers(
  spaceId: string,
  knownOwnerId?: string | null,
): Promise<SpaceMemberInfo[]> {
  const id = spaceId.trim()
  if (!id) return []
  const records = await pb.collection('space_members').getFullList({
    filter: `space = "${id}"`,
    expand: 'user',
    sort: 'created',
    fields: '*,expand.user.id,expand.user.name,expand.user.email',
    requestKey: `space-members-list:${id}`,
  })
  const ownerUserId =
    String(knownOwnerId ?? '').trim() || (await resolveSpaceOwnerId(id))
  // 极端情况 owner 字段全空：把最早成员当群主，保证 UI 有一个 isOwner
  const owner = ownerUserId || String(records[0]?.user ?? '').trim()
  return records
    .map((record) => {
      const expanded = record.expand?.user as RecordModel | undefined
      const userId = String(
        (typeof expanded === 'object' && expanded ? expanded.id : record.user) ?? '',
      ).trim()
      if (!userId) return null
      const name = String(expanded?.name ?? '').trim()
      const email = String(expanded?.email ?? '').trim()
      const label = name || email.split('@')[0] || '成员'
      return {
        id: record.id,
        userId,
        name: label,
        email,
        letter: label.slice(0, 1).toUpperCase(),
        created: String(record.created ?? record.id ?? ''),
        isOwner: userId === owner,
      } satisfies SpaceMemberInfo
    })
    .filter((item): item is SpaceMemberInfo => item !== null)
}

/**
 * @description 轻量成员计数：只用 totalItems，不 expand，供账本卡片并发 enrich
 * @param spaceId 账本 id
 * @returns 人数；失败返回 0
 */
export async function countSpaceMembersFast(spaceId: string): Promise<number> {
  const id = spaceId.trim()
  if (!id) return 0
  try {
    const page = await pb.collection('space_members').getList(1, 1, {
      filter: `space = "${id}"`,
      fields: 'id',
      requestKey: `space-member-count:${id}`,
    })
    return page.totalItems
  } catch {
    return 0
  }
}

/**
 * @description
 * 生成新邀请码并写入当前用户的 space_members 行，同时刷新短时过期点。
 * 每次打开邀请都刷新，降低旧码被长期转发的风险。
 * @param space 当前账本（需含有效 memberId）
 * @returns 带新 inviteCode/inviteExpires 的 SpaceInfo 副本
 * @throws PB update 失败
 */
export async function refreshInviteCode(space: SpaceInfo): Promise<SpaceInfo> {
  const code = randomInviteCode()
  const expires = new Date(Date.now() + INVITE_TTL_MS).toISOString()
  await pb.collection('space_members').update(space.memberId, {
    invite_code: code,
    invite_expires: expires,
  })
  return { ...space, inviteCode: code, inviteExpires: expires }
}

/**
 * @description
 * 通过 6 位邀请码加入账本：校验格式 → 查找持码成员行 → 校验未过期 → 若尚未是成员则 create。
 * 已是成员时直接返回该账本，实现幂等加入。
 * @param userId 当前用户
 * @param rawCode 邀请码原文
 * @returns 加入后的 SpaceInfo
 * @throws 码无效/过期/加入后列表找不到
 */
export async function joinSpaceByInviteCode(
  userId: string,
  rawCode: string,
): Promise<SpaceInfo> {
  const code = rawCode.trim()
  if (!/^\d{6}$/.test(code)) {
    throw new Error('请输入 6 位邀请码')
  }

  let host: RecordModel
  try {
    host = await pb.collection('space_members').getFirstListItem(`invite_code = "${code}"`, {
      expand: 'space',
    })
  } catch {
    // 查无记录统一提示「无效」，避免枚举是否存在某码
    throw new Error('邀请码无效')
  }

  const expiresRaw = String(host.invite_expires ?? '').trim()
  const expiresAt = expiresRaw ? Date.parse(expiresRaw) : NaN
  // 无过期字段或已过期都拒绝，迫使对方重新 refreshInviteCode
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new Error('邀请码已过期，请让对方重新生成')
  }

  const spaceId = String(host.space ?? '').trim()
  if (!spaceId) throw new Error('邀请码无效')

  try {
    await pb.collection('space_members').getFirstListItem(
      `space = "${spaceId}" && user = "${userId}"`,
    )
    // 已是成员：跳过 create，后面直接 list 返回
  } catch {
    await pb.collection('space_members').create({
      space: spaceId,
      user: userId,
    })
  }

  const spaces = await listUserSpaces(userId)
  const joined = spaces.find((item) => item.id === spaceId)
  if (!joined) throw new Error('加入失败，请重试')
  return joined
}
