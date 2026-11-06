/**
 * @deprecated Schema 部分已收编到 pb_migrations/。
 * 本脚本仅保留「业务数据回填 / 清理」用途；不要用它代替迁移加字段。
 */
/**
 * 用途：给账本相关关系打开 cascadeDelete，并清理孤儿行程。
 * 覆盖 trips.space、expenses.space、space_members.space，以及已存在的 expenses.trip；
 * 必要时补 trips.space，按账单回填行程所属账本，再删除无账本或无账单的行程。
 *
 * 前置环境变量：
 *   PB_URL 或 VITE_POCKETBASE_URL（默认 http://127.0.0.1:8090）
 *   ADMIN_EMAIL 或 PB_ADMIN_EMAIL
 *   ADMIN_PASSWORD 或 PB_ADMIN_PASS
 *
 * 危险操作：改集合字段（开启级联删除）、回写 trips.space、物理删除孤儿行程。
 * 无账单的空行程也会被删掉。确认目标库后再执行。
 *
 *   PB_URL=http://127.0.0.1:8090 ADMIN_EMAIL=... ADMIN_PASSWORD=... \
 *     node scripts/enable-space-cascade-delete.mjs
 */
import PocketBase from 'pocketbase'

const pbUrl =
  process.env.PB_URL ||
  process.env.VITE_POCKETBASE_URL ||
  'http://127.0.0.1:8090'
const email = process.env.ADMIN_EMAIL || process.env.PB_ADMIN_EMAIL || ''
const password = process.env.ADMIN_PASSWORD || process.env.PB_ADMIN_PASS || ''

if (!email || !password) {
  // Why: 没有超管凭据就退出，避免连上默认地址后做一半写入。
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD')
  process.exit(1)
}

function fieldsOf(col) {
  return Array.isArray(col.fields) ? [...col.fields] : []
}

function setCascade(fields, matcher, label) {
  let touched = 0
  const next = fields.map((field) => {
    if (field.type !== 'relation') return field
    if (!matcher(field)) return field
    if (field.cascadeDelete === true) {
      console.log(`[skip] ${label}.${field.name} cascadeDelete already true`)
      return field
    }
    touched += 1
    console.log(`[set] ${label}.${field.name} cascadeDelete: false → true`)
    return { ...field, cascadeDelete: true }
  })
  return { fields: next, touched }
}

const pb = new PocketBase(pbUrl)
pb.autoCancellation(false)

console.log(`PocketBase: ${pbUrl}`)
console.log(`Admin: ${email}`)
await pb.collection('_superusers').authWithPassword(email, password)
console.log('[ok] admin authenticated')

const spaces = await pb.collections.getOne('spaces')
const trips = await pb.collections.getOne('trips')
const expenses = await pb.collections.getOne('expenses')
const spaceMembers = await pb.collections.getOne('space_members')

// --- 1) Ensure trips.space exists ---
{
  let tripFields = fieldsOf(trips)
  const hasSpace = tripFields.some((f) => f.name === 'space' && f.type === 'relation')
  if (!hasSpace) {
    // Why: 没有 trips.space 时级联删不掉行程，必须先补关系字段。
    tripFields.push({
      name: 'space',
      type: 'relation',
      required: false,
      collectionId: spaces.id,
      cascadeDelete: true,
      maxSelect: 1,
      minSelect: 0,
    })
    await pb.collections.update(trips.id, { fields: tripFields })
    console.log('[ok] added trips.space (cascadeDelete=true)')
  } else {
    const { fields: next, touched } = setCascade(
      tripFields,
      (f) => f.name === 'space' || f.collectionId === spaces.id,
      'trips',
    )
    if (touched > 0) {
      // Why: 字段没变化就不写回，避免无意义地更新线上集合。
      await pb.collections.update(trips.id, { fields: next })
      console.log(`[ok] updated trips (${touched} field(s))`)
    }
  }
}

// --- 2) expenses.space + expenses.trip cascades ---
{
  let expFields = fieldsOf(expenses)
  let { fields: next, touched } = setCascade(
    expFields,
    (f) => f.name === 'space' || f.collectionId === spaces.id,
    'expenses',
  )
  const tripCascade = setCascade(
    next,
    (f) => f.name === 'trip' || f.collectionId === trips.id,
    'expenses',
  )
  next = tripCascade.fields
  touched += tripCascade.touched
  if (touched > 0) {
    // Why: 只在 cascadeDelete 从关到开时写回 expenses。
    await pb.collections.update(expenses.id, { fields: next })
    console.log(`[ok] updated expenses (${touched} field(s))`)
  } else {
    console.log('[ok] expenses cascades already set')
  }
}

// --- 3) space_members.space cascade ---
{
  const { fields: next, touched } = setCascade(
    fieldsOf(spaceMembers),
    (f) => f.name === 'space' || f.collectionId === spaces.id,
    'space_members',
  )
  if (touched > 0) {
    // Why: 成员关系没开级联时，删账本会留下指向已删 space 的成员行。
    await pb.collections.update(spaceMembers.id, { fields: next })
    console.log(`[ok] updated space_members (${touched} field(s))`)
  } else {
    console.log('[ok] space_members.space cascade already set')
  }
}

// --- 4) Backfill trips.space from expenses ---
console.log('[info] backfilling trips.space from expenses…')
const allExpenses = await pb.collection('expenses').getFullList({
  fields: 'id,space,tripName',
  batch: 200,
})
const allTrips = await pb.collection('trips').getFullList({
  fields: 'id,name,space',
  batch: 200,
})
const spaceIds = new Set(
  (await pb.collection('spaces').getFullList({ fields: 'id', batch: 200 })).map((s) => s.id),
)

/** tripName -> Map<spaceId, expenseCount> */
const tripNameSpaces = new Map()
for (const expense of allExpenses) {
  const tripName = String(expense.tripName ?? '').trim()
  const spaceId = String(expense.space ?? '').trim()
  if (!tripName || !spaceId || !spaceIds.has(spaceId)) continue
  if (!tripNameSpaces.has(tripName)) tripNameSpaces.set(tripName, new Map())
  const bySpace = tripNameSpaces.get(tripName)
  bySpace.set(spaceId, (bySpace.get(spaceId) || 0) + 1)
}

let backfilled = 0
let duplicated = 0
for (const trip of allTrips) {
  const tripId = trip.id
  const name = String(trip.name ?? '').trim()
  const currentSpace = String(trip.space ?? '').trim()
  if (!name) continue

  // Why: 已经指向现存账本的行程保持不动，避免覆盖正确归属。
  if (currentSpace && spaceIds.has(currentSpace)) continue

  const bySpace = tripNameSpaces.get(name)
  if (!bySpace || bySpace.size === 0) continue

  const ranked = [...bySpace.entries()].sort((a, b) => b[1] - a[1])
  const [primarySpace, ...rest] = ranked

  await pb.collection('trips').update(tripId, { space: primarySpace[0] })
  backfilled += 1

  // Why: 一条行程只能挂一个 space，同名出现在多个账本时要为其余账本克隆。
  for (const [spaceId] of rest) {
    try {
      await pb.collection('trips').getFirstListItem(
        `space = "${spaceId}" && name="${name.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`,
        { fields: 'id' },
      )
    } catch {
      // Why: 查到同名行程就跳过，只有该账本还没有这条名字时才克隆。
      await pb.collection('trips').create({ name, space: spaceId })
      duplicated += 1
    }
  }
}
console.log(`[ok] backfilled ${backfilled} trip(s), cloned ${duplicated} for multi-space names`)

// --- 5) Delete orphan trips ---
const refreshedTrips = await pb.collection('trips').getFullList({
  fields: 'id,name,space',
  batch: 200,
})
const expenseKeys = new Set(
  allExpenses
    .map((e) => `${String(e.space ?? '').trim()}::${String(e.tripName ?? '').trim()}`)
    .filter((k) => !k.startsWith('::') && !k.endsWith('::')),
)

let deleted = 0
for (const trip of refreshedTrips) {
  const name = String(trip.name ?? '').trim()
  const spaceId = String(trip.space ?? '').trim()
  // Why: 解散账本且未级联时会留下无 space 的行程；没有账单的空行程也会污染列表。
  const hardOrphan = !name || !spaceId || !spaceIds.has(spaceId)
  // Soft orphans: valid space but zero expenses and never referenced — safe to drop pollution.
  const softOrphan =
    !hardOrphan && name && spaceId && !expenseKeys.has(`${spaceId}::${name}`)

  if (!hardOrphan && !softOrphan) continue

  try {
    await pb.collection('trips').delete(trip.id)
    deleted += 1
    console.log(
      `[del] ${hardOrphan ? 'hard' : 'soft'}-orphan trip ${trip.id} name="${name}" space="${spaceId}"`,
    )
  } catch (error) {
    // Why: 单条删除失败不中断整批，便于看完还有哪些没删掉。
    console.warn(`[warn] failed to delete trip ${trip.id}:`, error?.message || error)
  }
}
console.log(`[ok] deleted ${deleted} orphan trip(s)`)

// Soft-orphan cleanup removes empty user-created trips too. Re-creating on demand via ensureTrip.

console.log('[done] cascade + cleanup complete')
