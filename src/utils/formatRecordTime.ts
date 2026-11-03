/** Parse PocketBase / ISO datetime into a local Date. */
function parseRecordDate(isoString: string): Date | null {
  const raw = isoString.trim()
  if (!raw) return null
  const date = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return null
  return date
}

/**
 * Smart record time for expense cards.
 * Same year → `MM-DD HH:mm`; other year → `YYYY-MM-DD HH:mm`.
 */
export function formatRecordTime(isoString: string, now = new Date()): string {
  const date = parseRecordDate(isoString)
  if (!date) return ''

  const currentYear = now.getFullYear()
  const recordYear = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  const mdhm = `${month}-${day} ${hour}:${minute}`

  if (recordYear === currentYear) return mdhm
  return `${recordYear}-${mdhm}`
}
