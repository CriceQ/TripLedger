/**
 * @file 账本创建、确保、改名、转让、解散、退出、reclaim
 * @description
 * 转让/退出/再加入只动 owner 或 space_members，不得改写 name。
 * 解散依赖 PB 侧 trips/expenses/space_members 的 cascadeDelete。
 */
import type { RecordModel } from 'pocketbase'
import { pb } from '@/api/pocketbase'
import { isPersonalSpaceName, spaceNameFromUser } from '@/api/spaces/labels'
import { listUserSpaces, resolveSpaceOwnerId } from '@/api/spaces/members'
import type { SpaceInfo } from '@/api/spaces/types'
import type { SpaceType } from '@/types'

/**
 * @description
 * 用户误退出后，最多重新加入「一个」仍归自己所有的个人账本（按账单数/成员数择优）。
 * 只扫 `owner = 自己` 的 space，禁止按「我的账本」这种通用名误加入他人账本。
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
    // 必须按 owner 收窄：通用名「我的账本」在多用户下会撞车，扫全库会把新人塞进别人的账本
    spaces = await pb.collection('spaces').getFullList({
      filter: `owner = "${uid}"`,
      fields: 'id,name,owner',
      requestKey: `reclaim-spaces:${uid}`,
    })
  } catch {
    // listRule 不允许按 owner 列账本：静默放弃 reclaim
    return 0
  }

  type Candidate = { id: string; name: string; expenseCount: number; memberCount: number }
  const candidates: Candidate[] = []

  for (const space of spaces) {
    const spaceId = String(space.id ?? '').trim()
    const name = String(space.name ?? '')
    const owner = String(space.owner ?? '').trim()
    if (!spaceId || exclude.has(spaceId) || owner !== uid) continue
    if (!isPersonalSpaceName(name, displayName)) continue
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
 * @description
 * 手动新建账本：名称原样入库（仅 trim），创建者写为 owner 并加入 space_members。
 * 创建后重新 listUserSpaces，保证返回结构与列表一致（含 expand）。
 * @param userId 当前用户（须与 authStore 一致）
 * @param rawName 用户输入的账本名
 * @returns 新建后的 SpaceInfo
 * @throws 空名、登录失效、或创建后列表找不到记录
 */
export async function createSpace(
  userId: string,
  rawName: string,
  spaceType: SpaceType = 'travel',
): Promise<SpaceInfo> {
  const name = rawName.trim()
  if (!name) throw new Error('请输入账本名称')
  if (!pb.authStore.isValid || pb.authStore.record?.id !== userId) {
    throw new Error('登录已失效，请重新登录')
  }
  const type = spaceType === 'daily' ? 'daily' : 'travel'
  const space = await pb.collection('spaces').create({
    name,
    owner: userId,
    spaceType: type,
  })
  // 部分旧库尚无 owner 字段：PB 会静默丢弃，不影响 name；有字段则应写上
  const savedName = String(space.name ?? '').trim()
  if (savedName !== name) {
    throw new Error('创建失败：账本名称未写入，请检查服务端 spaces.name 字段')
  }
  await pb.collection('space_members').create({
    space: space.id,
    user: userId,
  })
  const list = await listUserSpaces(userId)
  const created = list.find((item) => item.id === space.id)
  if (!created) throw new Error('创建失败，请重试')
  // expand 异常时 list 可能丢掉 name：以 create 回包为准
  if (!String(created.name ?? '').trim() || created.name === '未命名账本') {
    return { ...created, name, spaceType: type }
  }
  return { ...created, spaceType: created.spaceType || type }
}

/**
 * @description 用户已无任何账本时的兜底：再建一本个人默认账本（「我的账本」/「xx的账本」）
 * @param userId 当前用户
 * @param displayName 可选展示名，用于拼默认账本名
 * @returns 已有列表首项，或新建的默认账本
 */
export async function ensureDefaultSpace(
  userId: string,
  displayName?: string | null,
): Promise<SpaceInfo> {
  const existing = await listUserSpaces(userId)
  if (existing.length > 0) return existing[0]

  if (!pb.authStore.isValid || pb.authStore.record?.id !== userId) {
    throw new Error('登录已失效，请重新登录')
  }
  return createSpace(userId, spaceNameFromUser(displayName))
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
    // schema 无 owner 时 filter 常恒为 0 且不抛错，不能直接当成「零本自有」
    if (page.totalItems > 0) return page.totalItems
  } catch {
    // 继续走成员回退
  }
  const mine = await listUserSpaces(uid)
  const byField = mine.filter((item) => item.ownerId === uid).length
  if (byField > 0) return byField
  // owner 字段缺失：用最早成员回退，避免 UI 以为是群主却删不掉
  let count = 0
  for (const item of mine) {
    const oid = (item.ownerId || (await resolveSpaceOwnerId(item.id))).trim()
    if (oid === uid) count += 1
  }
  return count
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
 * 登录后确保用户至少有一个账本：先 list → 空则 reclaim（仅 owner=自己）→ 仍空则新建默认账本。
 * 新用户无任何成员关系时，reclaim 不会命中，必然走到创建（「xx的账本」/「我的账本」）。
 * 创建前 authRefresh，是因为过期 token 常表现为「list 空 + create 泛型 Failed」，
 * 直接 refresh 可把错误收敛成明确的「请重新登录」。
 * @param userId 当前用户
 * @param displayName 用于 reclaim 匹配，以及新建首本名称（「xx的账本」/「我的账本」）
 * @returns 用户账本列表
 * @throws 登录失效或无权创建
 */
/** 把库内 name 为空的自有账本补成「我的账本」/「xx的账本」（修复历史空名） */
async function repairBlankOwnedSpaceNames(
  userId: string,
  spaces: SpaceInfo[],
  displayName?: string | null,
): Promise<boolean> {
  const fallback = spaceNameFromUser(displayName)
  let changed = false
  for (const space of spaces) {
    if (space.ownerId && space.ownerId !== userId) continue
    try {
      const raw = await pb.collection('spaces').getOne(space.id, {
        fields: 'id,name,owner',
        requestKey: `repair-space-name:${space.id}`,
      })
      if (String(raw.name ?? '').trim()) continue
      const owner = String(raw.owner ?? '').trim()
      if (owner && owner !== userId) continue
      await pb.collection('spaces').update(space.id, { name: fallback })
      changed = true
    } catch {
      // 单本修复失败不阻断登录
    }
  }
  return changed
}

export async function ensureUserSpaces(
  userId: string,
  displayName?: string | null,
): Promise<SpaceInfo[]> {
  // 快路径：已有成员关系则跳过昂贵的 reclaim 扫库
  const existing = await listUserSpaces(userId)
  if (existing.length > 0) {
    const repaired = await repairBlankOwnedSpaceNames(userId, existing, displayName)
    return repaired ? listUserSpaces(userId) : existing
  }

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

  const spaceName = spaceNameFromUser(displayName)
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
