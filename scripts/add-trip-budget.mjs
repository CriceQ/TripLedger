/**
 * @deprecated Schema 已收编到 pb_migrations/。请勿再对生产库执行本脚本。
 * 新变更请新增官方迁移文件；数据回填类运维见 scripts/README.md。
 */
/**
 * 用途：为 trips 集合增加 Number 字段 `budget`（选填，表示行程预算金额）。
 *
 * 前置环境变量：
 *   PB_URL 或 VITE_POCKETBASE_URL（默认 http://127.0.0.1:8090）
 *   ADMIN_EMAIL 或 PB_ADMIN_EMAIL
 *   ADMIN_PASSWORD 或 PB_ADMIN_PASS
 *
 *   node scripts/add-trip-budget.mjs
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

const trips = await pb.collections.getOne('trips')
const fields = Array.isArray(trips.fields) ? [...trips.fields] : []

if (fields.some((f) => f.name === 'budget')) {
  console.log('[ok] trips.budget already exists')
  process.exit(0)
}

fields.push({
  name: 'budget',
  type: 'number',
  required: false,
  min: 0,
})

await pb.collections.update(trips.id, { fields })
console.log('[ok] added trips.budget (number, optional, min 0)')
