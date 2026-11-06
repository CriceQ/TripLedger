/**
 * @deprecated Schema 已收编到 pb_migrations/。请勿再对生产库执行本脚本。
 * 新变更请新增官方迁移文件；数据回填类运维见 scripts/README.md。
 */
/**
 * 用途：放宽 users 的 listRule / viewRule，使同账本成员能读到彼此资料（成员列表 expand:user 需要）。
 *
 * 前置环境变量：
 *   PB_URL 或 VITE_POCKETBASE_URL（默认 http://127.0.0.1:8090）
 *   ADMIN_EMAIL 或 PB_ADMIN_EMAIL
 *   ADMIN_PASSWORD 或 PB_ADMIN_PASS
 *
 * 危险操作：扩大用户资料的可见范围。本人仍可见；另外，与查看者同属至少一个账本的用户也会被列出。
 *
 *   set ADMIN_EMAIL=...
 *   set ADMIN_PASSWORD=...
 *   node scripts/patch-users-view-rule.mjs
 */
import PocketBase from 'pocketbase'

const pbUrl =
  process.env.PB_URL ||
  process.env.VITE_POCKETBASE_URL ||
  'http://127.0.0.1:8090'
const email = process.env.ADMIN_EMAIL || process.env.PB_ADMIN_EMAIL || ''
const password = process.env.ADMIN_PASSWORD || process.env.PB_ADMIN_PASS || ''

if (!email || !password) {
  // Why: 放宽用户可见范围必须先有超管身份。
  console.error('Need ADMIN_EMAIL and ADMIN_PASSWORD')
  process.exit(1)
}

// Self OR share at least one space with the viewer.
const CO_MEMBER_VIEW =
  'id = @request.auth.id || (@collection.space_members.user ?= id && @collection.space_members:auth.user ?= @request.auth.id && @collection.space_members.space ?= @collection.space_members:auth.space)'

const pb = new PocketBase(pbUrl)
pb.autoCancellation(false)
await pb.collection('_superusers').authWithPassword(email, password)

const users = await pb.collections.getOne('users')
// Why: 只改 list/view，创建和更新仍保持原规则，避免顺手放开写权限。
const updated = await pb.collections.update(users.id, {
  listRule: CO_MEMBER_VIEW,
  viewRule: CO_MEMBER_VIEW,
})
console.log('[ok] users.listRule =', updated.listRule)
console.log('[ok] users.viewRule =', updated.viewRule)
