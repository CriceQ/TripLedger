import type { RecordModel } from 'pocketbase'
import { pb } from './pocketbase'

export type SpaceInfo = {
  id: string
  name: string
  inviteCode: string
  inviteExpires: string
  memberId: string
  /** spaces.owner user id (creator / 群主) */
  ownerId: string
}

const CURRENT_SPACE_KEY = 'shilv.currentSpaceId'
/** Invite code lifetime (synced with invite modal countdown). */
export const INVITE_TTL_SECONDS = 60
const INVITE_TTL_MS = INVITE_TTL_SECONDS * 1000

export function loadSavedSpaceId(): string | null {
  const id = localStorage.getItem(CURRENT_SPACE_KEY)?.trim() ?? ''
  return id || null
}

export function saveCurrentSpaceId(id: string | null): void {
  const next = id?.trim() ?? ''
  if (!next) {
    localStorage.removeItem(CURRENT_SPACE_KEY)
    return
  }
  localStorage.setItem(CURRENT_SPACE_KEY, next)
}

export function randomInviteCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

export function spaceNameFromUser(name?: string | null): string {
  const label = name?.trim() || '我'
  return `${label}的账本`
}

/** Own ledger shows as 我的账本; others keep original name. */
export function displaySpaceLabel(spaceName: string, userName?: string | null): string {
  const name = spaceName.trim()
  if (!name) return name
  if (name === '我的账本') return name
  const label = userName?.trim() || '我'
  if (name === `${label}的账本`) return '我的账本'
  return name
}

/** Drop local/dev seed ledgers from UI lists. */
export function isNoiseSpaceName(name: string): boolean {
  return /debug-create-test/i.test(name.trim())
}

/** Personal ledger naming: 「我的账本」 / 「{昵称}的账本」. */
export function isPersonalSpaceName(spaceName: string, displayName?: string | null): boolean {
  const name = spaceName.trim()
  if (!name || isNoiseSpaceName(name)) return false
  if (name === '我的账本') return true
  const label = displayName?.trim() || '我'
  return name === `${label}的账本` || name === spaceNameFromUser(displayName)
}

function ownerIdFromSpace(expanded: RecordModel | undefined): string {
  if (!expanded) return ''
  const raw = expanded.owner
  if (typeof raw === 'object' && raw && 'id' in raw) {
    return String((raw as { id?: string }).id ?? '').trim()
  }
  return String(raw ?? '').trim()
}

function toSpaceInfo(member: RecordModel): SpaceInfo | null {
  const spaceId = String(
    (typeof member.expand?.space === 'object' && member.expand.space
      ? (member.expand.space as RecordModel).id
      : member.space) ?? '',
  ).trim()
  if (!spaceId) return null
  const expanded = member.expand?.space as RecordModel | undefined
  const name = String(expanded?.name ?? '未命名账本').trim() || '未命名账本'
  return {
    id: spaceId,
    name,
    inviteCode: String(member.invite_code ?? '').trim(),
    inviteExpires: String(member.invite_expires ?? '').trim(),
    memberId: member.id,
    ownerId: ownerIdFromSpace(expanded),
  }
}

export async function listUserSpaces(userId: string): Promise<SpaceInfo[]> {
  const members = await pb.collection('space_members').getFullList({
    filter: `user = "${userId}"`,
    expand: 'space',
    fields: '*,expand.space.id,expand.space.name,expand.space.owner',
    requestKey: `user-spaces:${userId}`,
  })
  return members
    .map(toSpaceInfo)
    .filter((item): item is SpaceInfo => item !== null)
    .filter((item) => !isNoiseSpaceName(item.name))
}

/**
 * Re-join at most one personal-named ledger the user left by mistake.
 * Never pile on extra empty 「xx的账本」 duplicates.
 */
export async function reclaimPersonalSpaces(
  userId: string,
  displayName?: string | null,
  options?: { excludeSpaceIds?: string[] },
): Promise<number> {
  const uid = userId.trim()
  if (!uid) return 0
  const exclude = new Set((options?.excludeSpaceIds ?? []).map((id) => id.trim()).filter(Boolean))

  const mine = await listUserSpaces(uid)
  if (mine.some((item) => isPersonalSpaceName(item.name, displayName))) {
    return 0
  }

  let spaces: RecordModel[]
  try {
    spaces = await pb.collection('spaces').getFullList({
      fields: 'id,name',
      requestKey: `reclaim-spaces:${uid}`,
    })
  } catch {
    return 0
  }

  type Candidate = { id: string; name: string; expenseCount: number; memberCount: number }
  const candidates: Candidate[] = []

  for (const space of spaces) {
    const spaceId = String(space.id ?? '').trim()
    const name = String(space.name ?? '')
    if (!spaceId || exclude.has(spaceId) || !isPersonalSpaceName(name, displayName)) continue
    try {
      await pb.collection('space_members').getFirstListItem(
        `space = "${spaceId}" && user = "${uid}"`,
        { requestKey: `reclaim-check:${spaceId}:${uid}` },
      )
      continue
    } catch {
      // not a member yet
    }

    let expenseCount = 0
    let memberCount = 0
    try {
      const [expenses, members] = await Promise.all([
        pb.collection('expenses').getList(1, 1, {
          filter: `space = "${spaceId}"`,
          fields: 'id',
          requestKey: `reclaim-exp:${spaceId}`,
        }),
        pb.collection('space_members').getFullList({
          filter: `space = "${spaceId}"`,
          fields: 'id',
          requestKey: `reclaim-mem:${spaceId}`,
        }),
      ])
      expenseCount = expenses.totalItems
      memberCount = members.length
    } catch {
      // Prefer spaces we can inspect; still allow join with zeros.
    }
    candidates.push({ id: spaceId, name, expenseCount, memberCount })
  }

  if (candidates.length === 0) return 0

  candidates.sort(
    (a, b) =>
      b.expenseCount - a.expenseCount ||
      b.memberCount - a.memberCount ||
      a.name.localeCompare(b.name, 'zh'),
  )
  const best = candidates[0]
  // Skip barren duplicates when a richer ledger exists among candidates —
  // we only join the best one either way.
  await pb.collection('space_members').create({
    space: best.id,
    user: uid,
  })
  return 1
}

/** Resolve owner user id from spaces.owner (fallback: earliest member). */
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
    // fall through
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
 * Leave a shared ledger as a non-owner member.
 * Deletes the caller's space_members row only.
 */
export async function leaveSpace(space: SpaceInfo, userId: string): Promise<void> {
  const uid = userId.trim()
  if (!uid) throw new Error('未登录')

  const ownerId = (space.ownerId || (await resolveSpaceOwnerId(space.id))).trim()
  if (ownerId && ownerId === uid) {
    throw new Error('群主不能退出，请使用「解散账本」')
  }

  // Always resolve the caller's membership row from server (avoid stale id).
  let membershipId = ''
  try {
    const mine = await pb.collection('space_members').getFirstListItem(
      `space = "${space.id}" && user = "${uid}"`,
      { fields: 'id,user', requestKey: `leave-mine:${space.id}:${uid}` },
    )
    membershipId = String(mine.id ?? '').trim()
  } catch {
    throw new Error('未找到你在该账本的成员记录')
  }
  if (!membershipId) throw new Error('无法退出：成员记录无效')

  try {
    await pb.collection('space_members').delete(membershipId)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? '删除失败')
    throw new Error(`退出失败：${message}`)
  }

  // Verify removal
  try {
    await pb.collection('space_members').getFirstListItem(
      `space = "${space.id}" && user = "${uid}"`,
      { fields: 'id', requestKey: `leave-verify:${space.id}:${uid}` },
    )
    throw new Error('退出失败：服务器仍保留你的成员记录')
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('退出失败')) throw error
    // 404 / not found → success
  }
}

/** Owner removes another member from the ledger. */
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

export async function countSpaceMembers(spaceId: string): Promise<number> {
  const id = spaceId.trim()
  if (!id) return 0
  const members = await pb.collection('space_members').getFullList({
    filter: `space = "${id}"`,
    fields: 'id',
  })
  return members.length
}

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
    return 0
  }
}

export type SpaceMemberInfo = {
  id: string
  userId: string
  name: string
  email: string
  letter: string
  created: string
  isOwner: boolean
}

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

export async function createSpace(userId: string, rawName: string): Promise<SpaceInfo> {
  const name = rawName.trim()
  if (!name) throw new Error('请输入账本名称')
  if (!pb.authStore.isValid || pb.authStore.record?.id !== userId) {
    throw new Error('登录已失效，请重新登录')
  }
  const space = await pb.collection('spaces').create({
    name,
    owner: userId,
  })
  await pb.collection('space_members').create({
    space: space.id,
    user: userId,
  })
  const list = await listUserSpaces(userId)
  const created = list.find((item) => item.id === space.id)
  if (!created) throw new Error('创建失败，请重试')
  return created
}

/** Create a private fallback ledger when the user has none left. */
export async function ensureDefaultSpace(userId: string): Promise<SpaceInfo> {
  const existing = await listUserSpaces(userId)
  if (existing.length > 0) return existing[0]

  if (!pb.authStore.isValid || pb.authStore.record?.id !== userId) {
    throw new Error('登录已失效，请重新登录')
  }
  return createSpace(userId, '默认账本')
}

/** Transfer ledger ownership. Caller must be current owner; target must be a member. */
export async function transferSpaceOwnership(
  spaceId: string,
  currentUserId: string,
  newOwnerUserId: string,
): Promise<void> {
  const sid = spaceId.trim()
  const uid = currentUserId.trim()
  const nextOwner = newOwnerUserId.trim()
  if (!sid || !uid || !nextOwner) throw new Error('转让参数无效')
  if (uid === nextOwner) throw new Error('不能转让给自己')

  const ownerId = await resolveSpaceOwnerId(sid)
  if (!ownerId || ownerId !== uid) {
    throw new Error('只有群主可以转让账本')
  }

  const ownedCount = await countOwnedSpaces(uid)
  if (ownedCount <= 1) {
    throw new Error(
      '你至少需要保留一个由自己创建的账本，无法转让唯一账本。请先新建一个账本。',
    )
  }

  try {
    await pb.collection('space_members').getFirstListItem(
      `space = "${sid}" && user = "${nextOwner}"`,
      { fields: 'id', requestKey: `transfer-member:${sid}:${nextOwner}` },
    )
  } catch {
    throw new Error('对方不是该账本成员')
  }

  try {
    await pb.collection('spaces').update(sid, { owner: nextOwner })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? '更新失败')
    throw new Error(`转让失败：${message}`)
  }

  const verified = await resolveSpaceOwnerId(sid)
  if (verified !== nextOwner) {
    throw new Error('转让失败：群主未更新')
  }
}

/** How many spaces the user currently owns (spaces.owner = userId). */
export async function countOwnedSpaces(userId: string): Promise<number> {
  const uid = userId.trim()
  if (!uid) return 0
  try {
    const page = await pb.collection('spaces').getList(1, 1, {
      filter: `owner = "${uid}"`,
      fields: 'id',
      requestKey: `owned-count:${uid}`,
    })
    return page.totalItems
  } catch {
    // Fallback: count from memberships with ownerId
    const mine = await listUserSpaces(uid)
    return mine.filter((item) => item.ownerId === uid).length
  }
}

/**
 * Owner dissolves ledger by deleting the space record.
 * Requires PB schema cascadeDelete on expenses.space & space_members.space.
 * Blocks deleting the last owned ledger.
 */
export async function dissolveSpace(space: SpaceInfo, userId: string): Promise<void> {
  const uid = userId.trim()
  if (!uid) throw new Error('未登录')

  const ownerId = (space.ownerId || (await resolveSpaceOwnerId(space.id))).trim()
  if (!ownerId || ownerId !== uid) {
    throw new Error('只有群主可以解散账本')
  }

  const ownedCount = await countOwnedSpaces(uid)
  if (ownedCount <= 1) {
    throw new Error('你至少需要保留一个由自己创建的账本。请先新建一个账本，再对本账本进行操作。')
  }

  try {
    await pb.collection('spaces').delete(space.id)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? '删除失败')
    throw new Error(`解散失败：${message}`)
  }
}

/**
 * Batch-delete private owned ledgers after UI safety checks.
 * Shared / non-owned / last-owned are rejected up front (no partial delete).
 */
export async function batchDissolvePrivateSpaces(
  spaces: SpaceInfo[],
  userId: string,
  options?: { knownOwnedCount?: number },
): Promise<number> {
  const uid = userId.trim()
  if (!uid) throw new Error('未登录')
  const targets = spaces.filter((item) => item.id.trim())
  if (targets.length === 0) return 0

  for (const space of targets) {
    const ownerId = (space.ownerId || '').trim()
    if (!ownerId || ownerId !== uid) {
      throw new Error('所选账本中包含共享账本。为保证数据安全，请单独进入账本进行解散或退出操作。')
    }
  }

  const ownedCount =
    typeof options?.knownOwnedCount === 'number'
      ? options.knownOwnedCount
      : await countOwnedSpaces(uid)
  if (ownedCount - targets.length < 1) {
    throw new Error('你至少需要保留一个由自己创建的账本。')
  }

  await Promise.all(
    targets.map(async (space) => {
      try {
        await pb.collection('spaces').delete(space.id)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error ?? '删除失败')
        throw new Error(`删除失败：${message}`)
      }
    }),
  )
  return targets.length
}

export async function ensureUserSpaces(
  userId: string,
  displayName?: string | null,
): Promise<SpaceInfo[]> {
  // Fast path: already a member of at least one ledger — skip reclaim scan.
  const existing = await listUserSpaces(userId)
  if (existing.length > 0) return existing

  // Empty membership: try reclaim once, then create if still empty.
  try {
    await reclaimPersonalSpaces(userId, displayName)
  } catch {
    // ignore — fall through
  }
  const afterReclaim = await listUserSpaces(userId)
  if (afterReclaim.length > 0) return afterReclaim

  if (!pb.authStore.isValid || pb.authStore.record?.id !== userId) {
    throw new Error('登录已失效，请重新登录')
  }

  // Guest/expired tokens make listRule filter everything out (empty list) and
  // createRule reject with a generic "Failed to create record." — refresh first.
  try {
    await pb.collection('users').authRefresh()
  } catch {
    pb.authStore.clear()
    throw new Error('登录已失效，请重新登录')
  }

  const spaceName = spaceNameFromUser(displayName).trim() || '我的账本'
  try {
    const space = await pb.collection('spaces').create({
      name: spaceName,
      owner: userId,
    })
    await pb.collection('space_members').create({
      space: space.id,
      user: userId,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? '')
    if (/failed to create record/i.test(message)) {
      throw new Error('登录已失效或无权创建账本，请重新登录')
    }
    throw error
  }
  return listUserSpaces(userId)
}

/** Lightweight member count (no expand). */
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

/** Always refresh code + short-lived expiry when inviting. */
export async function refreshInviteCode(space: SpaceInfo): Promise<SpaceInfo> {
  const code = randomInviteCode()
  const expires = new Date(Date.now() + INVITE_TTL_MS).toISOString()
  await pb.collection('space_members').update(space.memberId, {
    invite_code: code,
    invite_expires: expires,
  })
  return { ...space, inviteCode: code, inviteExpires: expires }
}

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
    throw new Error('邀请码无效')
  }

  const expiresRaw = String(host.invite_expires ?? '').trim()
  const expiresAt = expiresRaw ? Date.parse(expiresRaw) : NaN
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new Error('邀请码已过期，请让对方重新生成')
  }

  const spaceId = String(host.space ?? '').trim()
  if (!spaceId) throw new Error('邀请码无效')

  try {
    await pb.collection('space_members').getFirstListItem(
      `space = "${spaceId}" && user = "${userId}"`,
    )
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
