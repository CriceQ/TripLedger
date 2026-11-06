/**
 * @deprecated Schema 已收编到 pb_migrations/。请勿再对生产库执行本脚本。
 * 新变更请新增官方迁移文件；数据回填类运维见 scripts/README.md。
 */
/**
 * Add expenses.createdBy -> users relation (optional).
 *
 *   set ADMIN_EMAIL=...
 *   set ADMIN_PASSWORD=...
 *   node scripts/patch-expense-created-by.mjs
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
const expenses = await pb.collections.getOne('expenses')
const fields = Array.isArray(expenses.fields) ? [...expenses.fields] : []

if (fields.some((f) => f.name === 'createdBy')) {
  console.log('[ok] expenses.createdBy already exists')
} else {
  fields.push({
    name: 'createdBy',
    type: 'relation',
    required: false,
    collectionId: users.id,
    cascadeDelete: false,
    maxSelect: 1,
    minSelect: 0,
  })
  await pb.collections.update(expenses.id, { fields })
  console.log('[ok] added expenses.createdBy')
}
