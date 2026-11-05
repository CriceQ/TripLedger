/**
 * @file 账单消费时间 / 记录时间智能格式化
 * @description
 * 当年：`MM-DD HH:mm`；跨年：`YYYY-MM-DD HH:mm`（必须带年，避免 2025/2026 同月日混淆）。
 * 消费与创建接近时，卡片底部「记录于」可隐藏。
 */

const ONE_HOUR_MS = 60 * 60 * 1000

/**
 * @description 将 PB/ISO 字符串解析为本地 Date；非法则 null
 */
function parseRecordDate(isoString: string): Date | null {
  const raw = isoString.trim()
  if (!raw) return null
  const date = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return null
  return date
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * @description 智能短格式：当年省略年，跨年强制带 YYYY。
 * @param date 已解析的本地时刻
 * @param now 可选「现在」，便于单测
 * @param includeTime 是否附带 HH:mm；无有效时间时可 false
 */
export function formatSmartDateTime(
  date: Date,
  now = new Date(),
  includeTime = true,
): string {
  const y = date.getFullYear()
  const md = `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
  const datePart = y === now.getFullYear() ? md : `${y}-${md}`
  if (!includeTime) return datePart
  return `${datePart} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

/**
 * @description 从账单 date + time 拼本地消费时刻；无 time 视为 00:00。
 */
export function parseExpenseConsumeDate(
  date: string,
  time?: string,
): Date | null {
  const day = date.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const rawTime = (time ?? '').trim()
  const hasTime = /^\d{1,2}:\d{2}/.test(rawTime)
  const hm = hasTime ? rawTime.slice(0, 5) : '00:00'
  const [hh, mm] = hm.split(':').map((part) => Number(part))
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null
  const [y, m, d] = day.split('-').map((part) => Number(part))
  const parsed = new Date(y, m - 1, d, hh, mm, 0, 0)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed
}

/**
 * @description
 * 通用智能时间格式化（消费/记录共用）。
 * - 当年：`MM-DD HH:mm`
 * - 跨年：`YYYY-MM-DD HH:mm`
 * @param dateString YYYY-MM-DD、ISO，或「日期 + 可选 HH:mm」
 * @param timeOptional 账单 time 字段；与 YYYY-MM-DD 搭配时使用
 */
export function formatExpenseTime(
  dateString: string,
  timeOptional?: string,
  now = new Date(),
): string {
  const raw = dateString.trim()
  if (!raw) return ''

  // 账单消费：date + time
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const hasTime = Boolean((timeOptional ?? '').trim().match(/^\d{1,2}:\d{2}/))
    const parsed = parseExpenseConsumeDate(raw, timeOptional)
    if (!parsed) return raw
    return formatSmartDateTime(parsed, now, hasTime)
  }

  // ISO / PB created
  const parsed = parseRecordDate(raw)
  if (!parsed) return raw
  return formatSmartDateTime(parsed, now, true)
}

/**
 * @description 卡片顶部消费时间（跨年带年）。
 */
export function formatExpenseConsumeTime(
  date: string,
  time?: string,
  now = new Date(),
): string {
  return formatExpenseTime(date, time, now)
}

/**
 * @description 卡片底部「记录于」时间（跨年带年）。
 */
export function formatRecordTime(isoString: string, now = new Date()): string {
  return formatExpenseTime(isoString, undefined, now)
}

/**
 * @description
 * 消费时间与创建时间是否「够近」：同一自然日，或相差 ≤ 1 小时。
 * 为真时底部「记录于」视为冗余，可隐藏。
 */
export function isConsumeCloseToCreated(
  date: string,
  time: string | undefined,
  createdIso: string,
): boolean {
  const consume = parseExpenseConsumeDate(date, time)
  const created = parseRecordDate(createdIso)
  if (!consume || !created) return false

  const sameDay =
    consume.getFullYear() === created.getFullYear() &&
    consume.getMonth() === created.getMonth() &&
    consume.getDate() === created.getDate()
  if (sameDay) return true

  return Math.abs(consume.getTime() - created.getTime()) <= ONE_HOUR_MS
}
