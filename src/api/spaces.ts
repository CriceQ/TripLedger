/**
 * @file 账本（spaces）与成员（space_members）全部网络逻辑
 * @description
 * 账本名称一律信任数据库 `spaces.name`，禁止按当前用户动态拼接「xx的账本」。
 * 转让/退出/再加入只动 owner 或 space_members，不得改写 name。
 * 解散依赖 PB 侧 trips/expenses/space_members 的 cascadeDelete。
 */
import type { RecordModel } from 'pocketbase'
import { pb } from './pocketbase'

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
}

/** localStorage：记住上次选中的账本，冷启动可恢复 */
const CURRENT_SPACE_KEY = 'shilv.currentSpaceId'

/**
 * 邀请码有效期（秒）。与邀请弹窗倒计时保持一致；过短易体验差，过长有被转发滥用风险。
 */
export const INVITE_TTL_SECONDS = 60
/** 邀请码有效期毫秒，供 Date 计算 */
const INVITE_TTL_MS = INVITE_TTL_SECONDS * 1000

/**
 * @description 读取本地缓存的当前账本 id
 * @returns 非空 id 或 null
 */
export function loadSavedSpaceId(): string | null {
  const id = localStorage.getItem(CURRENT_SPACE_KEY)?.trim() ?? ''
  return id || null
}

/**
 * @description 持久化当前账本；传空则清除（退出最后一个账本时）
 * @param id 账本 id 或 null
 */
export function saveCurrentSpaceId(id: string | null): void {
  const next = id?.trim() ?? ''
  if (!next) {
    localStorage.removeItem(CURRENT_SPACE_KEY)
    return
  }
  localStorage.setItem(CURRENT_SPACE_KEY, next)
}

/**
 * @description 生成 6 位数字邀请码（100000–999999），与加入校验 /^\d{6}$/ 对齐
 * @returns 六位数字字符串
 */
export function randomInviteCode(): string {
  // 100000 + [0,900000) → 闭区间约 100000–999999，保证恒为 6 位
  return String(Math.floor(100000 + Math.random() * 900000))
}

/**
 * @deprecated 遗留：按用户名拼「xx的账本」。UI 标题禁止再用；仅 reclaim 启发式匹配旧数据。
 * @param name 用户展示名
 * @returns 拼接后的旧式账本名
 */
export function spaceNameFromUser(name?: string | null): string {
  const label = name?.trim() || '我'
  return `${label}的账本`
}

/**
 * @description
 * 账本展示标题：强制返回库内 name。第二参数保留仅为兼容旧调用签名，故意忽略，
 * 避免再出现「B 看到全是 A的账本 / 转让后再加入变成我的账本」的显示污染。
 * @param spaceName 数据库 spaces.name
 * @param _userName 已废弃，勿用于拼接
 * @returns trim 后的名称，空则「未命名账本」
 */
export function displaySpaceLabel(spaceName: string, _userName?: string | null): string {
  return String(spaceName ?? '').trim() || '未命名账本'
}

/**
 * @description 过滤本地/脚本种下的测试账本，避免出现在正式列表
 * @param name 账本名
 * @returns 是否为噪声名
 */
export function isNoiseSpaceName(name: string): boolean {
  return /debug-create-test/i.test(name.trim())
}

/**
 * @description
 * 判断是否像「个人默认账本」名称（我的账本 / xx的账本）。
 * 仅供 reclaimPersonalSpaces 找回误退的旧账本；UI 不得用此逻辑改写标题。
 * @param spaceName 账本名
 * @param displayName 当前用户展示名（匹配旧拼接规则）
 * @returns 是否视为可回收的个人账本名
 */
export function isPersonalSpaceName(spaceName: string, displayName?: string | null): boolean {
  const name = spaceName.trim()
  if (!name || isNoiseSpaceName(name)) return false
  if (name === '我的账本') return true
  const label = displayName?.trim() || '我'
  return name === `${label}的账本` || name === spaceNameFromUser(displayName)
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
  const members = await pb.collection('space_members').getFullList({
    filter: `user = "${userId}"`,
    expand: 'space,space.owner',
    fields:
      '*,expand.space.id,expand.space.name,expand.space.owner,expand.space.expand.owner.id,expand.space.expand.owner.name,expand.space.expand.owner.email',
    requestKey: `user-spaces:${userId}`,
  })
  return members
    .map(toSpaceInfo)
    .filter((item): item is SpaceInfo => item !== null)
    .filter((item) => !isNoiseSpaceName(item.name))
}

/**
 * @description
 * 用户误退出后，最多重新加入「一个」像个人账本的旧 space（按账单数/成员数择优）。
 * 故意只 join 一条，避免一次扫库堆出多个空的「xx的账本」。
 * @param userId 当前用户
 * @param displayName 用于匹配旧式个人账本名
 * @param options.excludeSpaceIds 排除的 space id
 * @returns 实际重新加入的数量（0 或 1）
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
  // 已有个人形态账本则不必再 reclaim，防止重复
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
    // listRule 可能不允许列全部 spaces：静默放弃 reclaim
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
      // 已是成员则跳过
      continue
    } catch {
      // 404：尚未加入，可作为候选
    }

    let expenseCount = 0
    let memberCount = 0
    try {
      // 用账单数/成员数排序，优先找回「更有内容」的旧账本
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
      // 统计失败仍允许以 0 入候选，避免因权限读不到计数就永远 reclaim 不了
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
  // 无论有多少候选，只 join 最优的一条
  await pb.collection('space_members').create({
    space: best.id,
    user: uid,
  })
  return 1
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
 * @description
 * 非群主退出共享账本：只删自己的 space_members 行，不动 spaces / 他人数据。
 * 删前重新向服务器解析 membership id，避免本地缓存的 memberId 过期误删。
 * 删后再查一次：若仍存在则视为失败（防规则静默拒绝）。
 * @param space 账本摘要
 * @param userId 当前用户
 * @throws 群主尝试退出、找不到成员行、删除未生效等
 */
export async function leaveSpace(space: SpaceInfo, userId: string): Promise<void> {
  const uid = userId.trim()
  if (!uid) throw new Error('未登录')

  const ownerId = (space.ownerId || (await resolveSpaceOwnerId(space.id))).trim()
  if (ownerId && ownerId === uid) {
    throw new Error('群主不能退出，请使用「解散账本」')
  }

  // 始终以服务端成员行为准，避免 stale memberId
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

  // 二次确认：若还能查到自己，说明 deleteRule 未真正删除
  try {
    await pb.collection('space_members').getFirstListItem(
      `space = "${space.id}" && user = "${uid}"`,
      { fields: 'id', requestKey: `leave-verify:${space.id}:${uid}` },
    )
    throw new Error('退出失败：服务器仍保留你的成员记录')
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('退出失败')) throw error
    // 404 / not found → 退出成功
  }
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
 * @description
 * 手动新建账本：名称原样入库（仅 trim），创建者写为 owner 并加入 space_members。
 * 创建后重新 listUserSpaces，保证返回结构与列表一致（含 expand）。
 * @param userId 当前用户（须与 authStore 一致）
 * @param rawName 用户输入的账本名
 * @returns 新建后的 SpaceInfo
 * @throws 空名、登录失效、或创建后列表找不到记录
 */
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

/**
 * @description 用户已无任何账本时的兜底：创建名为「默认账本」的私人账本（非注册首本）
 * @param userId 当前用户
 * @returns 已有列表首项，或新建的默认账本
 */
export async function ensureDefaultSpace(userId: string): Promise<SpaceInfo> {
  const existing = await listUserSpaces(userId)
  if (existing.length > 0) return existing[0]

  if (!pb.authStore.isValid || pb.authStore.record?.id !== userId) {
    throw new Error('登录已失效，请重新登录')
  }
  return createSpace(userId, '默认账本')
}

/**
 * @description
 * 修改账本名称。前端二次校验群主；PB updateRule 应为 `@request.auth.id = owner` 双保险。
 * 成功后重新 list，避免本地只改字符串而 expand 字段陈旧。
 * @param spaceId 账本 id
 * @param currentUserId 操作者
 * @param rawName 新名称
 * @returns 刷新后的 SpaceInfo
 * @throws 非群主、空名、登录失效、或 update 失败
 */
export async function renameSpace(
  spaceId: string,
  currentUserId: string,
  rawName: string,
): Promise<SpaceInfo> {
  const sid = spaceId.trim()
  const uid = currentUserId.trim()
  const name = rawName.trim()
  if (!sid || !uid) throw new Error('参数无效')
  if (!name) throw new Error('账本名称不能为空')
  if (!pb.authStore.isValid || pb.authStore.record?.id !== uid) {
    throw new Error('登录已失效，请重新登录')
  }

  const ownerId = await resolveSpaceOwnerId(sid)
  if (!ownerId || ownerId !== uid) {
    throw new Error('只有群主才能修改账本名称')
  }

  try {
    await pb.collection('spaces').update(sid, { name })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? '更新失败')
    throw new Error(`修改失败：${message}`)
  }

  const list = await listUserSpaces(uid)
  const updated = list.find((item) => item.id === sid)
  if (!updated) throw new Error('修改成功，但刷新账本失败，请下拉重试')
  return updated
}

/**
 * @description
 * 转让群主：只更新 spaces.owner，**绝不写 name**（防止名称被改成「我的账本」）。
 * 要求操作者是当前群主、对方已是成员，且操作者转让后仍至少保留一个自有账本。
 * @param spaceId 账本 id
 * @param currentUserId 当前群主
 * @param newOwnerUserId 新群主（须已是成员）
 * @throws 权限/唯一账本保护/对方非成员/校验失败
 */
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
    // 只改 owner，禁止顺带改 name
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

/**
 * @description 统计用户当前拥有的账本数；spaces 列表失败时回退到 memberships.ownerId
 * @param userId 用户 id
 * @returns 拥有数量
 */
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
    // listRule 受限时用已加入列表里的 ownerId 估算，保证「最后一本」保护仍生效
    const mine = await listUserSpaces(uid)
    return mine.filter((item) => item.ownerId === uid).length
  }
}

/**
 * @description
 * 群主解散账本：删除 spaces 行，依赖 schema cascade 清掉 trips/expenses/members。
 * 禁止解散「唯一自有账本」，避免用户落到零账本且无法记账。
 * @param space 目标账本
 * @param userId 操作者
 * @throws 非群主、唯一保护、删除失败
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
 * @description
 * 批量删除「私人且自有」账本。任一条非自有（共享）则整批拒绝，避免半成功难回滚。
 * @param spaces 待删账本
 * @param userId 操作者
 * @param options.knownOwnedCount 可选：UI 已算好的自有数量，减少一次网络往返
 * @returns 实际删除条数
 * @throws 含共享、会删光子自有、或单条删除失败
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

/**
 * @description
 * 登录后确保用户至少有一个账本：先 list → 空则 reclaim → 仍空则创建「我的账本」。
 * 创建前 authRefresh，是因为过期 token 常表现为「list 空 + create 泛型 Failed」，
 * 直接 refresh 可把错误收敛成明确的「请重新登录」。
 * @param userId 当前用户
 * @param displayName 传给 reclaim 匹配旧个人账本名（创建首本时故意不用它拼名称）
 * @returns 用户账本列表
 * @throws 登录失效或无权创建
 */
export async function ensureUserSpaces(
  userId: string,
  displayName?: string | null,
): Promise<SpaceInfo[]> {
  // 快路径：已有成员关系则跳过昂贵的 reclaim 扫库
  const existing = await listUserSpaces(userId)
  if (existing.length > 0) return existing

  // 空成员：尝试找回误退的个人账本，再决定是否新建
  try {
    await reclaimPersonalSpaces(userId, displayName)
  } catch {
    // reclaim 失败不阻断后续创建
  }
  const afterReclaim = await listUserSpaces(userId)
  if (afterReclaim.length > 0) return afterReclaim

  if (!pb.authStore.isValid || pb.authStore.record?.id !== userId) {
    throw new Error('登录已失效，请重新登录')
  }

  // Guest/过期 token：listRule 滤空 + createRule 报 Failed to create — 先 refresh
  try {
    await pb.collection('users').authRefresh()
  } catch {
    pb.authStore.clear()
    throw new Error('登录已失效，请重新登录')
  }

  // 注册后系统首本固定「我的账本」；displayName 仅给 reclaim 用，此处显式丢弃防误用
  void displayName
  try {
    const space = await pb.collection('spaces').create({
      name: '我的账本',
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
