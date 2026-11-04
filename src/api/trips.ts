/**
 * @file 行程（trips）按账本隔离的读写
 * @description
 * 历史上曾存在「全局拉 trips」导致删账本后行程串到其他账本的问题。
 * 本模块所有查询/写入必须带 space 条件；ensure / rename / delete 也不允许跨账本回落。
 */
import { pb } from '@/api/pocketbase'

/**
 * @description 转义 PB filter 字符串中的反斜杠与双引号，防止行程名注入破坏 filter
 * @param value 原始字段值
 * @returns 可安全拼进 filter 的字符串
 */
function escapeFilter(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
}

/**
 * @description 去掉零宽字符并 trim；部分输入法/粘贴会带 \u200b 导致「同名不同串」
 * @param name 原始行程名
 * @returns 规范化名称
 */
function normalizeTripName(name: string): string {
  return name.replace(/\u200b/g, '').trim()
}

/**
 * @description 强制要求有效 spaceId，避免误操作打到无账本过滤的请求
 * @param spaceId 账本 id
 * @returns trim 后的 id
 * @throws 空 id 时抛出「请先选择账本」
 */
function requireSpaceId(spaceId: string): string {
  const id = spaceId.trim()
  if (!id) throw new Error('请先选择账本')
  return id
}

/**
 * @description 仅拉取指定账本下的行程名列表（禁止跨 space）
 * @param spaceId 账本 id
 * @returns 排序后的行程名称数组
 * @throws PB 请求失败
 */
export async function fetchTripNames(spaceId: string): Promise<string[]> {
  const sid = requireSpaceId(spaceId)
  const records = await pb.collection('trips').getFullList({
    filter: `space = "${escapeFilter(sid)}"`,
    sort: 'name',
    fields: 'id,name,space',
    requestKey: `trips:${sid}`,
  })
  return records
    .map((record) => String(record.name ?? '').trim())
    .filter(Boolean)
}

/**
 * @description
 * 在指定账本内「有则复用、无则创建」行程行。
 * 创建与查找之间的竞态用二次 getFirstListItem 兜底；仍失败则返回名称字符串，
 * 避免因行程表问题阻断账本主流程加载。
 * @param name 行程名称
 * @param spaceId 账本 id
 * @returns 最终使用的行程名（空输入返回 ''）
 */
export async function ensureTrip(name: string, spaceId: string): Promise<string> {
  const sid = requireSpaceId(spaceId)
  const next = normalizeTripName(name)
  if (!next) return ''

  const nameFilter = `space = "${escapeFilter(sid)}" && name="${escapeFilter(next)}"`

  try {
    const existing = await pb.collection('trips').getFirstListItem(nameFilter, {
      fields: 'id,name,space',
      requestKey: `trip-get:${sid}:${next}`,
    })
    return String(existing.name ?? next)
  } catch {
    // 404：本账本尚无该行程，进入创建
  }

  try {
    const created = await pb.collection('trips').create({ name: next, space: sid })
    return String(created.name ?? next)
  } catch {
    try {
      // 并发创建时可能已有另一请求先写入，再查一次即可
      const existing = await pb.collection('trips').getFirstListItem(nameFilter, {
        fields: 'id,name,space',
      })
      return String(existing.name ?? next)
    } catch {
      // 校验失败或持续竞态：不阻断记账页加载，先返回规范化名称
      return next
    }
  }
}

/**
 * @description
 * 批量确保名称存在后，再只返回本账本的行程列表。
 * 故意不在失败时回退到「全局 trips」，以免再次引入跨账本污染。
 * @param names 需要确保存在的行程名
 * @param spaceId 账本 id
 * @returns 本账本当前全部行程名；列表拉取失败时退回本次 unique 输入
 */
export async function ensureTrips(names: string[], spaceId: string): Promise<string[]> {
  const sid = requireSpaceId(spaceId)
  const unique = [
    ...new Set(names.map((name) => normalizeTripName(name)).filter(Boolean)),
  ]
  if (unique.length > 0) {
    await Promise.all(unique.map((name) => ensureTrip(name, sid)))
  }
  try {
    return await fetchTripNames(sid)
  } catch {
    // 列表失败时至少让 UI 能显示刚 ensure 的名字
    return unique
  }
}

/**
 * @description
 * 重命名本账本内行程：更新 trips 行（若存在），并同步改写该 space 下 expenses.tripName。
 * trips 行缺失时仍改账单字段，避免「只有账单引用、没有 trips 行」时改名无效。
 * @param oldName 原行程名
 * @param newName 新行程名
 * @param spaceId 账本 id
 * @returns 实际生效的名称（无效入参时返回 oldName）
 * @throws PB 更新失败
 */
export async function renameTrip(
  oldName: string,
  newName: string,
  spaceId: string,
): Promise<string> {
  const sid = requireSpaceId(spaceId)
  const from = oldName.trim()
  const to = newName.trim()
  if (!from || !to || from === to) return from

  let tripId = ''
  try {
    const existing = await pb.collection('trips').getFirstListItem(
      `space = "${escapeFilter(sid)}" && name="${escapeFilter(from)}"`,
      { fields: 'id,name,space' },
    )
    tripId = existing.id
  } catch {
    // 可能只有 expenses.tripName 引用而没有 trips 行，后面仍要改账单
  }

  if (tripId) {
    await pb.collection('trips').update(tripId, { name: to, space: sid })
  } else {
    await ensureTrip(to, sid)
  }

  // 必须带 space 过滤，严禁改到其他账本同名行程的账单
  const expenses = await pb.collection('expenses').getFullList({
    filter: `space = "${escapeFilter(sid)}" && tripName = "${escapeFilter(from)}"`,
  })
  await Promise.all(
    expenses.map((record) => pb.collection('expenses').update(record.id, { tripName: to })),
  )

  return to
}

/**
 * @description
 * 删除本账本某行程：先删该 space 下相关账单，再删 trips 行（无行则忽略）。
 * @param name 行程名
 * @param spaceId 账本 id
 * @returns 删除的账单条数
 * @throws 删账单过程中的 PB 错误
 */
export async function deleteTripWithExpenses(name: string, spaceId: string): Promise<number> {
  const sid = requireSpaceId(spaceId)
  const tripName = name.trim()
  if (!tripName) return 0

  const expenses = await pb.collection('expenses').getFullList({
    filter: `space = "${escapeFilter(sid)}" && tripName = "${escapeFilter(tripName)}"`,
  })
  await Promise.all(expenses.map((record) => pb.collection('expenses').delete(record.id)))

  try {
    const trip = await pb.collection('trips').getFirstListItem(
      `space = "${escapeFilter(sid)}" && name="${escapeFilter(tripName)}"`,
      { fields: 'id,name,space' },
    )
    await pb.collection('trips').delete(trip.id)
  } catch {
    // 本账本无对应 trips 行：账单已清即可
  }

  return expenses.length
}
