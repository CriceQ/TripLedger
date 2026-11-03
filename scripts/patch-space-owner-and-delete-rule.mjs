/**
 * 1) Add spaces.owner → users (if missing), backfill from earliest space_member
 * 2) space_members.deleteRule = user = @request.auth.id
 *
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/patch-space-owner-and-delete-rule.mjs
 */
import PocketBase from 'pocketbase'

const pbUrl =
  process.env.PB_URL ||
  process.env.VITE_POCKETBASE_URL ||
  'http://127.0.0.1:8090'
const email = process.env.ADMIN_EMAIL || ''
const password = process.env.ADMIN_PASSWORD || ''

if (!email || !password) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD')
  process.exit(1)
}

const pb = new PocketBase(pbUrl)
pb.autoCancellation(false)

console.log('PocketBase:', pbUrl)
await pb.collection('_superusers').authWithPassword(email, password)
console.log('[ok] admin auth')

const users = await pb.collections.getOne('users')
const spaces = await pb.collections.getOne('spaces')
const membersCol = await pb.collections.getOne('space_members')

const spaceFields = Array.isArray(spaces.fields) ? [...spaces.fields] : []
const ownerIdx = spaceFields.findIndex((f) => f.name === 'owner')
if (ownerIdx < 0) {
  spaceFields.push({
    name: 'owner',
    type: 'relation',
    required: false,
    collectionId: users.id,
    cascadeDelete: false,
    maxSelect: 1,
  })
  await pb.collections.update(spaces.id, { fields: spaceFields })
  console.log('[ok] added spaces.owner')
} else {
  console.log('[skip] spaces.owner exists')
}

const allSpaces = await pb.collection('spaces').getFullList({ fields: 'id,owner' })
let backfilled = 0
for (const space of allSpaces) {
  if (String(space.owner ?? '').trim()) continue
  const earliest = await pb.collection('space_members').getList(1, 1, {
    filter: `space = "${space.id}"`,
    sort: 'created',
    fields: 'user',
  })
  const ownerUser = String(earliest.items[0]?.user ?? '').trim()
  if (!ownerUser) continue
  await pb.collection('spaces').update(space.id, { owner: ownerUser })
  backfilled += 1
}
console.log(`[ok] backfilled ${backfilled}`)

await pb.collections.update(membersCol.id, {
  deleteRule: 'user = @request.auth.id',
})
console.log('[ok] space_members.deleteRule updated')
