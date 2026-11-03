import PocketBase from 'pocketbase'

const pb = new PocketBase(process.env.PB_URL || 'http://127.0.0.1:8090')
pb.autoCancellation(false)

await pb.collection('_superusers').authWithPassword(
  process.env.ADMIN_EMAIL,
  process.env.ADMIN_PASSWORD,
)

const all = await pb.collection('expenses').getFullList({ batch: 200 })
let n = 0
let skipped = 0

for (const rec of all) {
  if (String(rec.created || '').trim()) {
    skipped += 1
    continue
  }
  const date = String(rec.date || '').trim()
  const time = (String(rec.time || '').trim() || '00:00').slice(0, 5)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    console.log('skip bad date', rec.id, date)
    continue
  }
  const iso = new Date(`${date}T${time}:00+08:00`).toISOString()
  try {
    const updated = await pb.collection('expenses').update(rec.id, { created: iso })
    console.log('ok', rec.item, '->', updated.created)
    n += 1
  } catch (e) {
    console.log('fail', rec.id, e.message, JSON.stringify(e.response))
  }
}

console.log(JSON.stringify({ backfilled: n, alreadyHad: skipped, total: all.length }))
