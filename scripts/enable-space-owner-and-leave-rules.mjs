/**
 * @deprecated Schema 部分已收编到 pb_migrations/。
 * 本脚本仅保留「业务数据回填 / 清理」用途；不要用它代替迁移加字段。
 */
/**
 * 用途：补 spaces.owner（按最早一名成员回填），并收紧退出与账本改删规则。
 *   1) 没有 owner 时新增指向 users 的关系（不级联删除用户）
 *   2) space_members.deleteRule 改为只能删除自己的成员记录
 *   3) spaces 的 delete / update 仅 owner
 *
 * 前置环境变量：
 *   PB_URL 或 VITE_POCKETBASE_URL（默认 http://127.0.0.1:8090）
 *   ADMIN_EMAIL 或 PB_ADMIN_EMAIL
 *   ADMIN_PASSWORD 或 PB_ADMIN_PASS
 *
 * 危险操作：回填 owner 并立即收紧线上 API 规则。最早成员若不是实际群主，所有权会授错；
 * 没有成员的账本不会被回填，收紧后可能无人能更新或删除。
 *
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/enable-space-owner-and-leave-rules.mjs
 */
import PocketBase from 'pocketbase'

const pbUrl =
  process.env.PB_URL ||
  process.env.VITE_POCKETBASE_URL ||
  'http://127.0.0.1:8090'
const email = process.env.ADMIN_EMAIL || process.env.PB_ADMIN_EMAIL || ''
const password = process.env.ADMIN_PASSWORD || process.env.PB_ADMIN_PASS || ''

if (!email || !password) {
  // Why: 没有超管凭据不能改规则，也不应连上默认地址做回填。
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD')
  process.exit(1)
}

const pb = new PocketBase(pbUrl)
pb.autoCancellation(false)

console.log('PocketBase:', pbUrl)
await pb.collection('_superusers').authWithPassword(email, password)
console.log('[ok] admin authenticated')

const users = await pb.collections.getOne('users')
const spaces = await pb.collections.getOne('spaces')
const members = await pb.collections.getOne('space_members')

const spaceFields = Array.isArray(spaces.fields) ? [...spaces.fields] : []
const ownerIdx = spaceFields.findIndex((f) => f.name === 'owner')
if (ownerIdx < 0) {
  // Why: 老库没有 owner 字段时，后面的 owner 规则无法生效。
  spaceFields.push({
    name: 'owner',
    type: 'relation',
    required: false,
    collectionId: users.id,
    cascadeDelete: false,
    maxSelect: 1,
  })
  await pb.collections.update(spaces.id, { fields: spaceFields })
  console.log('[ok] added spaces.owner')
} else {
  console.log('[skip] spaces.owner exists')
}

const allSpaces = await pb.collection('spaces').getFullList({ fields: 'id,owner' })
let backfilled = 0
for (const space of allSpaces) {
  // Why: 已有群主不覆盖，避免把后加入的成员写成 owner。
  if (String(space.owner ?? '').trim()) continue
  const earliest = await pb.collection('space_members').getList(1, 1, {
    filter: `space = "${space.id}"`,
    sort: 'created',
    fields: 'user',
  })
  const ownerUser = String(earliest.items[0]?.user ?? '').trim()
  // Why: 没有成员就无法推断群主，留空比写错人安全。
  if (!ownerUser) continue
  await pb.collection('spaces').update(space.id, { owner: ownerUser })
  backfilled += 1
}
console.log(`[ok] backfilled owner on ${backfilled} space(s)`)

// Why: 退出是删自己的成员行；规则过宽时成员能删掉别人的成员资格。
await pb.collections.update(members.id, {
  deleteRule: 'user = @request.auth.id',
})
console.log('[ok] space_members.deleteRule = user = @request.auth.id')

// Why: 解散和改名都只留给群主，避免同组成员互相删账本。
await pb.collections.update(spaces.id, {
  deleteRule: '@request.auth.id = owner',
  updateRule: '@request.auth.id = owner',
})
console.log('[ok] spaces delete/update restricted to owner')
