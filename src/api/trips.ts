import { pb } from './pocketbase'

function escapeFilter(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
}

export async function fetchTripNames(): Promise<string[]> {
  // trips collection rejects `-created` on this PB instance; sort client-side instead.
  const records = await pb.collection('trips').getFullList({ sort: 'name' })
  return records
    .map((record) => String(record.name ?? '').trim())
    .filter(Boolean)
}

function normalizeTripName(name: string): string {
  return name.replace(/\u200b/g, '').trim()
}

export async function ensureTrip(name: string): Promise<string> {
  const next = normalizeTripName(name)
  if (!next) return ''

  try {
    const existing = await pb
      .collection('trips')
      .getFirstListItem(`name="${escapeFilter(next)}"`)
    return String(existing.name ?? next)
  } catch {
    // not found → create
  }

  try {
    const created = await pb.collection('trips').create({ name: next })
    return String(created.name ?? next)
  } catch {
    try {
      const existing = await pb
        .collection('trips')
        .getFirstListItem(`name="${escapeFilter(next)}"`)
      return String(existing.name ?? next)
    } catch {
      // Create may fail validation / race; never block ledger load.
      return next
    }
  }
}

export async function ensureTrips(names: string[]): Promise<string[]> {
  const unique = [
    ...new Set(names.map((name) => normalizeTripName(name)).filter(Boolean)),
  ]
  if (unique.length === 0) return fetchTripNames()
  await Promise.all(unique.map((name) => ensureTrip(name)))
  try {
    return await fetchTripNames()
  } catch {
    return unique
  }
}

export async function renameTrip(
  oldName: string,
  newName: string,
  spaceId: string,
): Promise<string> {
  const from = oldName.trim()
  const to = newName.trim()
  if (!from || !to || from === to) return from

  let tripId = ''
  try {
    const existing = await pb
      .collection('trips')
      .getFirstListItem(`name="${escapeFilter(from)}"`)
    tripId = existing.id
  } catch {
    // trip row may be missing; still rename expenses
  }

  if (tripId) {
    await pb.collection('trips').update(tripId, { name: to })
  } else {
    await ensureTrip(to)
  }

  const expenses = await pb.collection('expenses').getFullList({
    filter: `space = "${escapeFilter(spaceId)}" && tripName = "${escapeFilter(from)}"`,
  })
  await Promise.all(
    expenses.map((record) => pb.collection('expenses').update(record.id, { tripName: to })),
  )

  return to
}

export async function deleteTripWithExpenses(name: string, spaceId: string): Promise<number> {
  const tripName = name.trim()
  if (!tripName) return 0

  const expenses = await pb.collection('expenses').getFullList({
    filter: `space = "${escapeFilter(spaceId)}" && tripName = "${escapeFilter(tripName)}"`,
  })
  await Promise.all(expenses.map((record) => pb.collection('expenses').delete(record.id)))

  try {
    const trip = await pb
      .collection('trips')
      .getFirstListItem(`name="${escapeFilter(tripName)}"`)
    await pb.collection('trips').delete(trip.id)
  } catch {
    // no trips row
  }

  return expenses.length
}
