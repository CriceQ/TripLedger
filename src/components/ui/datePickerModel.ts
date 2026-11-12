/**
 * @file DatePicker 纯函数与常量
 * @description 年月边界、ISO 解析、切月等与 React 无关的逻辑，供 DatePicker 主文件调用。
 */

/** 横向滑动阈值（px）；且横向须 ≥ 纵向 × 该系数，才算切月 */
export const SWIPE_MIN_DX = 50
export const SWIPE_AXIS_RATIO = 1.5

export const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const month = index + 1
  return { value: String(month), label: `${month}月` }
})

/** @description 日、月补成两位，写回字符串才能保持 YYYY-MM-DD。 */
export function pad(value: number) {
  return String(value).padStart(2, '0')
}

/**
 * @description 严格解析 YYYY-MM-DD。格式不对或日历溢出返回 null。
 */
export function parseIsoDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return { year, month, day }
}

export function toIso(year: number, month: number, day: number) {
  return `${year}-${pad(month)}-${pad(day)}`
}

export function shiftMonth(year: number, month: number, delta: number) {
  const date = new Date(year, month - 1 + delta, 1)
  return { year: date.getFullYear(), month: date.getMonth() + 1 }
}

export function yearBounds() {
  const now = new Date().getFullYear()
  return { min: now - 15, max: now + 2, now }
}

export function buildYearOptions() {
  const { min, max } = yearBounds()
  return Array.from({ length: max - min + 1 }, (_, index) => {
    const year = min + index
    return { value: String(year), label: `${year}年` }
  })
}

export function clampYearMonth(year: number, month: number) {
  const { min, max } = yearBounds()
  const safeYear = Math.min(max, Math.max(min, year))
  const safeMonth = Math.min(12, Math.max(1, month))
  return { year: safeYear, month: safeMonth }
}

export function todayCursor() {
  const now = new Date()
  return clampYearMonth(now.getFullYear(), now.getMonth() + 1)
}
