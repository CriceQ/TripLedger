/**
 * @deprecated Schema 已收编到 pb_migrations/。请勿再对生产库执行本脚本。
 * 新变更请新增官方迁移文件；数据回填类运维见 scripts/README.md。
 */
/**
 * 用途：补 spaces.owner 并按最早成员回填；把 space_members.deleteRule 收成只能删自己。
 * 不修改 spaces 自身的 update / delete（那一步见 enable-space-owner-and-leave-rules 或 patch-spaces-owner-rules）。
 *
 * 前置环境变量：ADMIN_EMAIL、ADMIN_PASSWORD（必填）
 *   PB_URL 或 VITE_POCKETBASE_URL（默认 http://127.0.0.1:8090）
 *
 * 危险操作：给线上账本写入 owner，并收紧成员删除规则。回填猜错群主会影响后续只允许 owner 的操作。
 *
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/patch-space-owner-and-delete-rule.mjs
 */
import PocketBase from 'pocketbase'

const pbUrl =
  process.env.PB_URL ||
  process.env.VITE_POCKETBASE_URL ||
  'http://127.0.0.1:8090'
const email = process.env.ADMIN_EMAIL || ''
const password = process.env.ADMIN_PASSWORD || ''

if (!email || !password) {
  // Why: 没有超管凭据不能改字段和删除规则。
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD')
  process.exit(1)
}

const pb = new PocketBase(pbUrl)
pb.autoCancellation(false)

console.log('PocketBase:', pbUrl)
await pb.collection('_superusers').authWithPassword(email, password)
console.log('[ok] admin auth')

const users = await pb.collections.getOne('users')
const spaces = await pb.collections.getOne('spaces')
const membersCol = await pb.collections.getOne('space_members')

const spaceFields = Array.isArray(spaces.fields) ? [...spaces.fields] : []
const ownerIdx = spaceFields.findIndex((f) => f.name === 'owner')
if (ownerIdx < 0) {
  // Why: 老库没有 owner 时，后续「仅群主」规则没有字段可比较。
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
console.log(`[ok] backfilled ${backfilled}`)

// Why: 退出只能删自己的成员行，避免成员互相移除。
await pb.collections.update(membersCol.id, {
  deleteRule: 'user = @request.auth.id',
})
console.log('[ok] space_members.deleteRule updated')
