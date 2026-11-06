/**
 * @deprecated Schema 已收编到 pb_migrations/。请勿再对生产库执行本脚本。
 * 新变更请新增官方迁移文件；数据回填类运维见 scripts/README.md。
 */
/**
 * 用途：让成员列表能稳定排序，并允许同账本成员互相看到用户资料（expand:user）。
 *   1) 给 space_members 补 autodate 的 created / updated
 *   2) 放宽 users 的 listRule / viewRule 为「本人或同账本成员」
 *
 * 前置环境变量：
 *   PB_URL 或 VITE_POCKETBASE_URL（默认 http://127.0.0.1:8090）
 *   ADMIN_EMAIL 或 PB_ADMIN_EMAIL
 *   ADMIN_PASSWORD 或 PB_ADMIN_PASS
 *
 * 危险操作：放宽 users 的列表和详情规则，同账本成员能读到彼此资料。字段补齐本身不删数据。
 *
 *   set ADMIN_EMAIL=...
 *   set ADMIN_PASSWORD=...
 *   node scripts/patch-space-member-rules.mjs
 */
import PocketBase from 'pocketbase'

const pbUrl =
  process.env.PB_URL ||
  process.env.VITE_POCKETBASE_URL ||
  'http://127.0.0.1:8090'
const email = process.env.ADMIN_EMAIL || process.env.PB_ADMIN_EMAIL || ''
const password = process.env.ADMIN_PASSWORD || process.env.PB_ADMIN_PASS || ''

if (!email || !password) {
  // Why: 改 users 可见范围必须先有超管身份。
  console.error('Need ADMIN_EMAIL and ADMIN_PASSWORD')
  process.exit(1)
}

const CO_MEMBER_VIEW =
  'id = @request.auth.id || (@collection.space_members.user ?= id && @collection.space_members:auth.user ?= @request.auth.id && @collection.space_members.space ?= @collection.space_members:auth.space)'

const pb = new PocketBase(pbUrl)
pb.autoCancellation(false)
await pb.collection('_superusers').authWithPassword(email, password)

const members = await pb.collections.getOne('space_members')
const fields = Array.isArray(members.fields) ? [...members.fields] : []
const names = new Set(fields.map((f) => f.name))

// Why: 群主按 created 排序，缺这个字段时成员顺序不稳定。
if (!names.has('created')) {
  fields.push({
    name: 'created',
    type: 'autodate',
    onCreate: true,
    onUpdate: false,
  })
  console.log('[ok] will add space_members.created')
}
// Why: updated 与 created 成对，后续按更新时间排序才有字段可读。
if (!names.has('updated')) {
  fields.push({
    name: 'updated',
    type: 'autodate',
    onCreate: true,
    onUpdate: true,
  })
  console.log('[ok] will add space_members.updated')
}

const membersUpdated = await pb.collections.update(members.id, { fields })
console.log(
  '[ok] space_members fields =',
  membersUpdated.fields?.map((f) => f.name),
)

const users = await pb.collections.getOne('users')
// Why: expand:user 走 users 的 list/view，同账本成员默认互相不可见。
const usersUpdated = await pb.collections.update(users.id, {
  listRule: CO_MEMBER_VIEW,
  viewRule: CO_MEMBER_VIEW,
})
console.log('[ok] users.listRule =', usersUpdated.listRule)
console.log('[ok] users.viewRule =', usersUpdated.viewRule)
