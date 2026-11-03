/**
 * Enable cascadeDelete on expenses.space & space_members.space → spaces.
 *
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/enable-space-cascade-delete.mjs
 */
import PocketBase from 'pocketbase'

const pbUrl =
  process.env.PB_URL ||
  process.env.VITE_POCKETBASE_URL ||
  'http://127.0.0.1:8090'
const email = process.env.ADMIN_EMAIL || process.env.PB_ADMIN_EMAIL || ''
const password = process.env.ADMIN_PASSWORD || process.env.PB_ADMIN_PASS || ''

if (!email || !password) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD')
  process.exit(1)
}

const TARGETS = ['expenses', 'space_members']

function patchCascade(fields, spacesId, collectionName) {
  let touched = 0
  const next = fields.map((field) => {
    if (field.type !== 'relation') return field
    const pointsToSpaces =
      field.collectionId === spacesId || field.name === 'space'
    if (!pointsToSpaces) return field
    if (field.cascadeDelete === true) {
      console.log(`[skip] ${collectionName}.${field.name} cascadeDelete already true`)
      return field
    }
    touched += 1
    console.log(`[set] ${collectionName}.${field.name} cascadeDelete: false → true`)
    return { ...field, cascadeDelete: true }
  })
  return { fields: next, touched }
}

const pb = new PocketBase(pbUrl)
pb.autoCancellation(false)

console.log(`PocketBase: ${pbUrl}`)
console.log(`Admin: ${email}`)
await pb.collection('_superusers').authWithPassword(email, password)
console.log('[ok] admin authenticated')

const spaces = await pb.collections.getOne('spaces')
let total = 0
for (const name of TARGETS) {
  const col = await pb.collections.getOne(name)
  const fields = Array.isArray(col.fields) ? [...col.fields] : []
  const { fields: next, touched } = patchCascade(fields, spaces.id, name)
  if (touched > 0) {
    await pb.collections.update(col.id, { fields: next })
    console.log(`[ok] updated ${name} (${touched} field(s))`)
  }
  total += touched
}
console.log(total ? `[done] patched ${total} relation(s)` : '[done] nothing to change')
