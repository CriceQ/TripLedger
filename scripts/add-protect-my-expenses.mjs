/**
 * @deprecated Schema 已收编到 pb_migrations/。请勿再对生产库执行本脚本。
 * 新变更请新增官方迁移文件；数据回填类运维见 scripts/README.md。
 */
/**
 * 用途：为 users 集合增加 Boolean 字段 `protectMyExpenses`（默认 false）。
 * 开启后，同账本其他人不可改删该用户创建的账单（前端按 expand.createdBy 判断）。
 *
 * 前置环境变量：
 *   PB_URL 或 VITE_POCKETBASE_URL（默认 http://127.0.0.1:8090）
 *   ADMIN_EMAIL 或 PB_ADMIN_EMAIL
 *   ADMIN_PASSWORD 或 PB_ADMIN_PASS
 *
 *   node scripts/add-protect-my-expenses.mjs
 */
import PocketBase from 'pocketbase'

const pbUrl =
  process.env.PB_URL ||
  process.env.VITE_POCKETBASE_URL ||
  'http://127.0.0.1:8090'
const email = process.env.ADMIN_EMAIL || process.env.PB_ADMIN_EMAIL || ''
const password = process.env.ADMIN_PASSWORD || process.env.PB_ADMIN_PASS || ''

if (!email || !password) {
  console.error('Need ADMIN_EMAIL and ADMIN_PASSWORD')
  process.exit(1)
}

const pb = new PocketBase(pbUrl)
pb.autoCancellation(false)
await pb.collection('_superusers').authWithPassword(email, password)

const users = await pb.collections.getOne('users')
const fields = Array.isArray(users.fields) ? [...users.fields] : []

if (fields.some((f) => f.name === 'protectMyExpenses')) {
  console.log('[ok] users.protectMyExpenses already exists')
  process.exit(0)
}

fields.push({
  name: 'protectMyExpenses',
  type: 'bool',
  required: false,
  // PocketBase bool：未设时按 false；显式 default 便于 Admin UI 展示
})

await pb.collections.update(users.id, { fields })
console.log('[ok] added users.protectMyExpenses (bool, default false)')
