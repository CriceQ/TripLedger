/**
 * Allow space co-members to view each other's basic profile (needed for expand:user).
 *
 * Usage:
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
const updated = await pb.collections.update(users.id, {
  listRule: CO_MEMBER_VIEW,
  viewRule: CO_MEMBER_VIEW,
})
console.log('[ok] users.listRule =', updated.listRule)
console.log('[ok] users.viewRule =', updated.viewRule)
