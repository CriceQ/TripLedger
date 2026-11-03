/**
 * Fix space member listing:
 * 1) Add autodate created/updated on space_members (for stable sort / 群主)
 * 2) Allow co-members to view each other's user profile (expand:user)
 *
 * Usage:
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

if (!names.has('created')) {
  fields.push({
    name: 'created',
    type: 'autodate',
    onCreate: true,
    onUpdate: false,
  })
  console.log('[ok] will add space_members.created')
}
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
const usersUpdated = await pb.collections.update(users.id, {
  listRule: CO_MEMBER_VIEW,
  viewRule: CO_MEMBER_VIEW,
})
console.log('[ok] users.listRule =', usersUpdated.listRule)
console.log('[ok] users.viewRule =', usersUpdated.viewRule)
