/**
 * Restrict spaces update/delete to current owner.
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/patch-spaces-owner-rules.mjs
 */
import PocketBase from 'pocketbase'

const email = process.env.ADMIN_EMAIL || ''
const password = process.env.ADMIN_PASSWORD || ''
if (!email || !password) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD')
  process.exit(1)
}

const pb = new PocketBase(
  process.env.PB_URL || process.env.VITE_POCKETBASE_URL || 'http://127.0.0.1:8090',
)
pb.autoCancellation(false)
await pb.collection('_superusers').authWithPassword(email, password)

const OWNER_RULE = '@request.auth.id = owner'
const spaces = await pb.collections.getOne('spaces')
await pb.collections.update(spaces.id, {
  updateRule: OWNER_RULE,
  deleteRule: OWNER_RULE,
})
const verify = await pb.collections.getOne('spaces')
console.log('[ok] spaces.updateRule =', JSON.stringify(verify.updateRule))
console.log('[ok] spaces.deleteRule =', JSON.stringify(verify.deleteRule))
