/**
 * @deprecated Schema 已收编到 pb_migrations/。请勿再对生产库执行本脚本。
 * 新变更请新增官方迁移文件；数据回填类运维见 scripts/README.md。
 */
/**
 * 用途：创建 expense_logs 集合（账单修改审计）。
 * 字段：expense → expenses（cascadeDelete）、action、user → users、details（json）
 * 规则：同账本成员可读可写创建；禁止普通更新；删除靠级联或成员删除。
 *
 *   set PB_URL=http://120.77.250.125/pb
 *   set ADMIN_EMAIL=...
 *   set ADMIN_PASSWORD=...
 *   node scripts/add-expense-logs.mjs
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

const MEMBER_VIA_EXPENSE =
  'expense.space.space_members_via_space.user ?= @request.auth.id'
const CREATE_RULE = `${MEMBER_VIA_EXPENSE} && user = @request.auth.id`

const pb = new PocketBase(pbUrl)
pb.autoCancellation(false)
await pb.collection('_superusers').authWithPassword(email, password)

const list = await pb.collections.getFullList()
const existing = list.find((c) => c.name === 'expense_logs')
const expenses = list.find((c) => c.name === 'expenses')
const users = list.find((c) => c.name === 'users')
if (!expenses || !users) {
  console.error('expenses / users collection missing')
  process.exit(1)
}

const fields = [
  {
    name: 'expense',
    type: 'relation',
    required: true,
    collectionId: expenses.id,
    cascadeDelete: true,
    maxSelect: 1,
    minSelect: 0,
  },
  {
    name: 'action',
    type: 'text',
    required: true,
    max: 32,
  },
  {
    name: 'user',
    type: 'relation',
    required: true,
    collectionId: users.id,
    cascadeDelete: false,
    maxSelect: 1,
    minSelect: 0,
  },
  {
    name: 'details',
    type: 'json',
    required: false,
    maxSize: 2000000,
  },
  {
    name: 'created',
    type: 'autodate',
    onCreate: true,
    onUpdate: false,
  },
  {
    name: 'updated',
    type: 'autodate',
    onCreate: true,
    onUpdate: true,
  },
]

if (existing) {
  const current = Array.isArray(existing.fields) ? [...existing.fields] : []
  const byName = new Map(current.map((f) => [f.name, f]))
  let changed = false
  for (const field of fields) {
    const prev = byName.get(field.name)
    if (!prev) {
      current.push(field)
      changed = true
      continue
    }
    if (field.name === 'expense' && prev.cascadeDelete !== true) {
      const idx = current.findIndex((f) => f.name === 'expense')
      current[idx] = { ...prev, cascadeDelete: true }
      changed = true
    }
  }
  await pb.collections.update(existing.id, {
    fields: current,
    listRule: MEMBER_VIA_EXPENSE,
    viewRule: MEMBER_VIA_EXPENSE,
    createRule: CREATE_RULE,
    updateRule: null,
    deleteRule: MEMBER_VIA_EXPENSE,
  })
  console.log(changed ? '[ok] expense_logs updated' : '[ok] expense_logs already exists, rules refreshed')
  process.exit(0)
}

await pb.collections.create({
  name: 'expense_logs',
  type: 'base',
  listRule: MEMBER_VIA_EXPENSE,
  viewRule: MEMBER_VIA_EXPENSE,
  createRule: CREATE_RULE,
  updateRule: null,
  deleteRule: MEMBER_VIA_EXPENSE,
  fields,
})
console.log('[ok] created expense_logs')
