/**
 * @deprecated Schema 已收编到 pb_migrations/。请勿再对生产库执行本脚本。
 * 新变更请新增官方迁移文件；数据回填类运维见 scripts/README.md。
 */
/**
 * 用途：为 expenses 集合增加可选 JSON 字段 `metadata`（分类专属扩展）。
 * 前置：ADMIN_EMAIL、ADMIN_PASSWORD；可选 PB_URL（默认 http://127.0.0.1:8090）。
 * 说明：若无超管密码，也可在服务器上对 pb_data/data.db 做等价 schema 补丁（见运维记录）。
 * 危险操作：会改写 expenses 集合 schema；已存在 metadata 则跳过。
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

const expenses = await pb.collections.getOne('expenses')
const fields = Array.isArray(expenses.fields) ? [...expenses.fields] : []

if (fields.some((f) => f.name === 'metadata')) {
  console.log('[ok] expenses.metadata already exists')
  process.exit(0)
}

fields.push({
  name: 'metadata',
  type: 'json',
  required: false,
  maxSize: 2000000,
})

await pb.collections.update(expenses.id, { fields })
console.log('[ok] added expenses.metadata (json)')
