/**
 * @file 行程（trips）按账本隔离的读写
 * @description
 * 历史上曾存在「全局拉 trips」导致删账本后行程串到其他账本的问题。
 * 本模块所有查询/写入必须带 space 条件；ensure / rename / delete 也不允许跨账本回落。
 * `budget` 为选填数字（基准币种金额）；`fxRates` 为选填 JSON（1 外币 = N 基准币）。
 */
import { pb } from '@/api/pocketbase'
import { normalizeFxRates } from '@/utils/fx'

/** 行程行（名 + 可选预算 + 专属汇率 + 创建时间） */
export type TripRecord = {
  name: string
  /** 正数预算（基准币）；null 表示未设置 */
  budget: number | null
  /** 行程专属汇率；空对象表示未设 */
  fxRates: Record<string, number>
  /** PocketBase `created`（ISO）；缺失为空串 */
  created: string
}

/**
 * @description 转义 PB filter 字符串中的反斜杠与双引号，防止行程名注入破坏 filter
 */
function escapeFilter(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
}

function normalizeTripName(name: string): string {
  return name.replace(/\u200b/g, '').trim()
}

function requireSpaceId(spaceId: string): string {
  const id = spaceId.trim()
  if (!id) throw new Error('请先选择账本')
  return id
}

/**
 * @description 把 PB 数字字段收成「正数预算 / null」；0、负数、NaN 都当未设置
 */
export function normalizeTripBudget(raw: unknown): number | null {
  if (raw == null || raw === '') return null
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}

function mapTripRecord(record: Record<string, unknown>): TripRecord | null {
  const name = String(record.name ?? '').trim()
  if (!name) return null
  // PB 系统字段 created：勿用 fields 白名单裁掉；兼容空格分隔的 PB 时间串
  const createdRaw = record.created
  const created =
    typeof createdRaw === 'string'
      ? createdRaw.trim()
      : createdRaw != null
        ? String(createdRaw).trim()
        : ''
  return {
    name,
    budget: normalizeTripBudget(record.budget),
    fxRates: normalizeFxRates(record.fxRates),
    created,
  }
}

/**
 * @description 仅拉取指定账本下的行程（含 budget / created；禁止跨 space）
 * 不传 fields：避免白名单漏掉系统字段 created，导致「按创建时间」排序失效。
 * 服务端按 name 排即可；创建时间倒序在足迹页客户端完成。
 * @param opts.requestKey 传 `null` 关闭 autoCancel（下拉刷新用，避免被同账本其它拉取顶掉）
 */
export async function fetchTrips(
  spaceId: string,
  opts?: { requestKey?: string | null },
): Promise<TripRecord[]> {
  const sid = requireSpaceId(spaceId)
  const records = await pb.collection('trips').getFullList({
    filter: `space = "${escapeFilter(sid)}"`,
    sort: 'name',
    // undefined → 默认 trips:sid；显式 null → 不取消
    requestKey: opts && 'requestKey' in opts ? opts.requestKey : `trips:${sid}`,
  })
  return records
    .map((record) => mapTripRecord(record as unknown as Record<string, unknown>))
    .filter((row): row is TripRecord => Boolean(row))
}

export async function fetchTripNames(spaceId: string): Promise<string[]> {
  const rows = await fetchTrips(spaceId)
  return rows.map((row) => row.name)
}

/**
 * @description 在指定账本内「有则复用、无则创建」行程行。
 * 预算 / 汇率仅在新建时写入；已存在不覆盖。
 */
export async function ensureTrip(
  name: string,
  spaceId: string,
  budget?: number | null,
  fxRates?: Record<string, number> | null,
): Promise<string> {
  const sid = requireSpaceId(spaceId)
  const next = normalizeTripName(name)
  if (!next) return ''

  const nameFilter = `space = "${escapeFilter(sid)}" && name="${escapeFilter(next)}"`
  const budgetValue = normalizeTripBudget(budget)
  const ratesValue = normalizeFxRates(fxRates)

  try {
    const existing = await pb.collection('trips').getFirstListItem(nameFilter, {
      fields: 'id,name,space,budget,fxRates',
      requestKey: `trip-get:${sid}:${next}`,
    })
    return String(existing.name ?? next)
  } catch {
    // 404：本账本尚无该行程，进入创建
  }

  try {
    const payload: Record<string, unknown> = { name: next, space: sid }
    if (budgetValue != null) payload.budget = budgetValue
    if (Object.keys(ratesValue).length > 0) payload.fxRates = ratesValue
    const created = await pb.collection('trips').create(payload)
    return String(created.name ?? next)
  } catch {
    try {
      const existing = await pb.collection('trips').getFirstListItem(nameFilter, {
        fields: 'id,name,space,budget,fxRates',
      })
      return String(existing.name ?? next)
    } catch {
      return next
    }
  }
}

async function resolveTripId(tripName: string, sid: string): Promise<string> {
  try {
    const existing = await pb.collection('trips').getFirstListItem(
      `space = "${escapeFilter(sid)}" && name="${escapeFilter(tripName)}"`,
      { fields: 'id,name,space' },
    )
    return existing.id
  } catch {
    return ''
  }
}

/**
 * @description 更新本账本行程的预算（null / ≤0 表示清空）
 */
export async function updateTripBudget(
  name: string,
  spaceId: string,
  budget: number | null,
): Promise<number | null> {
  const sid = requireSpaceId(spaceId)
  const tripName = normalizeTripName(name)
  if (!tripName) return null
  const nextBudget = normalizeTripBudget(budget)

  let tripId = await resolveTripId(tripName, sid)
  if (!tripId) {
    await ensureTrip(tripName, sid, nextBudget)
    return nextBudget
  }

  await pb.collection('trips').update(tripId, {
    budget: nextBudget,
    space: sid,
  })
  return nextBudget
}

/**
 * @description 更新本账本行程的专属汇率表（空对象表示清空）
 */
export async function updateTripFxRates(
  name: string,
  spaceId: string,
  fxRates: Record<string, number> | null,
): Promise<Record<string, number>> {
  const sid = requireSpaceId(spaceId)
  const tripName = normalizeTripName(name)
  if (!tripName) return {}
  const nextRates = normalizeFxRates(fxRates)

  let tripId = await resolveTripId(tripName, sid)
  if (!tripId) {
    await ensureTrip(tripName, sid, null, nextRates)
    return nextRates
  }

  await pb.collection('trips').update(tripId, {
    fxRates: nextRates,
    space: sid,
  })
  return nextRates
}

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
    return unique
  }
}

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
    // 可能只有 expenses.tripName 引用而没有 trips 行
  }

  if (tripId) {
    await pb.collection('trips').update(tripId, { name: to, space: sid })
  } else {
    await ensureTrip(to, sid)
  }

  const expenses = await pb.collection('expenses').getFullList({
    filter: `space = "${escapeFilter(sid)}" && tripName = "${escapeFilter(from)}"`,
  })
  await Promise.all(
    expenses.map((record) => pb.collection('expenses').update(record.id, { tripName: to })),
  )

  return to
}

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
