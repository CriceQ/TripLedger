/** @file 新建行程弹窗的纯函数与滚轮选项 */

export const CREATE_TRIP_LINE_FIELD =
  'w-full min-w-0 border-b border-[#d4d4cf]/80 bg-transparent px-0 py-1.5 font-light text-[#4a5568] focus:outline-none focus:border-b-gray-400'

export const YEAR_OPTIONS = Array.from({ length: 11 }, (_, i) => {
  const y = String(2020 + i)
  return { value: y, label: `${y}年` }
})

export const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1),
  label: `${i + 1}月`,
}))

export function currentYearMonth() {
  const now = new Date()
  return { year: String(now.getFullYear()), month: String(now.getMonth() + 1) }
}

export function bareCityName(name: string) {
  return name.replace(/(特别行政区|自治州|地区|盟|市|区|县)$/, '')
}

export function parseBudgetInput(raw: string): number | null | 'invalid' {
  const text = raw.trim()
  if (!text) return null
  const n = Number(text.replace(/,/g, ''))
  if (!Number.isFinite(n) || n < 0) return 'invalid'
  if (n === 0) return null
  return n
}

/** 日常行程名：有城市则「深圳 2026年11月日常」，否则「2026年11月日常」 */
export function monthlyDailyName(year: string, month: string, cityLabel = '') {
  const period = `${year}年${Number(month)}月日常`
  const place = cityLabel.trim()
  return place ? `${place} ${period}` : period
}

/**
 * @description 输入框已是完整行程名则原样用；否则按「城市+年月」拼接。
 */
export function resolveTripNameFromInput(
  raw: string,
  year: string,
  month: string,
): string | null {
  const text = raw.trim()
  if (!text || text === '定位中...') return null
  if (text.includes('日常') || text.includes('开销')) return text
  if (/\d{4}年\d{1,2}月/.test(text)) return text
  const place = bareCityName(text)
  if (!place) return null
  return `${place}${year}年${Number(month)}月`
}

/** 聚焦输入框并把光标放到末尾，方便用户改名 */
export function focusInputEnd(input: HTMLInputElement | null, value: string) {
  if (!input) return
  input.focus()
  const len = value.length
  requestAnimationFrame(() => {
    try {
      input.setSelectionRange(len, len)
    } catch {
      // 部分 type 不支持选区，忽略即可
    }
  })
}
