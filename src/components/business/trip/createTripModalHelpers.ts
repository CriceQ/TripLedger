/** @file 新建行程弹窗的纯函数与滚轮选项 */

export const CREATE_TRIP_LINE_FIELD =
  'w-full min-w-0 border-b border-hairline/40 bg-transparent px-0 py-1.5 font-light text-ink focus:outline-none focus:border-b-ink-soft'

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

/** 末尾「YYYY年M月」或「YYYY年M月日常」 */
const TRIP_PERIOD_SUFFIX = /(\d{4})年(\d{1,2})月(日常)?\s*$/

/** @description 是否日常类行程名（含「日常 / 开销」） */
export function isDailyTripName(name: string): boolean {
  return /日常|开销/.test(name.trim())
}

/**
 * @description 去掉末尾全部年月/日常后缀，只留城市段（可连续剥多重错误拼接）
 */
export function stripTripPeriodSuffix(name: string): string {
  let text = name.trim()
  // 错误数据可能叠了多段「YYYY年M月(日常)?」，逐段剥干净
  while (TRIP_PERIOD_SUFFIX.test(text)) {
    text = text.replace(TRIP_PERIOD_SUFFIX, '').trim()
  }
  return text.replace(/\|+/g, ' ').replace(/\s+/g, ' ').trim()
}

/** 日常行程名：有城市则「深圳 2026年11月日常」，否则「2026年11月日常」 */
export function monthlyDailyName(year: string, month: string, cityLabel = '') {
  const period = `${year}年${Number(month)}月日常`
  const place = stripTripPeriodSuffix(cityLabel)
  const city = bareCityName(place) || place
  return city ? `${city}${period}` : period
}

/** @description 本月默认日常行程名（无城市）：如「2026年11月日常」 */
export function currentMonthlyDailyTripName(): string {
  const { year, month } = currentYearMonth()
  return monthlyDailyName(year, month, '')
}

/**
 * @description 在已有行程里找本月日常账（精确名优先，其次后缀匹配）。
 */
export function findCurrentMonthDailyTrip(
  trips: readonly string[],
): string | null {
  const exact = currentMonthlyDailyTripName()
  const trimmed = trips.map((name) => name.trim()).filter(Boolean)
  if (trimmed.includes(exact)) return exact
  const suffix = exact
  const hit = trimmed.find(
    (name) => name === suffix || name.endsWith(suffix) || name.includes(suffix),
  )
  return hit ?? null
}

/**
 * @description 按城市 + 年月拼行程名；daily 时后缀「日常」，且年月只出现一次。
 */
export function composeTripName(
  rawPlace: string,
  year: string,
  month: string,
  daily: boolean,
): string {
  const place = stripTripPeriodSuffix(rawPlace)
  const city = bareCityName(place) || place
  if (daily) return monthlyDailyName(year, month, city)
  if (!city) return `${year}年${Number(month)}月`
  return `${city}${year}年${Number(month)}月`
}

/**
 * @description 纠正「…月日常2026年11月」这类重复拼接；保留最后一段年月。
 */
export function normalizeTripName(name: string): string {
  const text = name.trim()
  if (!text) return text
  const matches = [...text.matchAll(/(\d{4})年(\d{1,2})月(日常)?/g)]
  if (matches.length === 0) return text
  const daily = isDailyTripName(text)
  const last = matches[matches.length - 1]
  const place = text.slice(0, matches[0].index ?? 0)
  return composeTripName(place, last[1], last[2], daily)
}

/**
 * @description 输入框已是完整/半成品行程名时，用滚轮年月重拼，避免年月叠两次。
 */
export function resolveTripNameFromInput(
  raw: string,
  year: string,
  month: string,
): string | null {
  const text = raw.trim()
  if (!text || text === '定位中...') return null
  const daily = isDailyTripName(text)
  if (daily || TRIP_PERIOD_SUFFIX.test(text)) {
    const place = stripTripPeriodSuffix(text)
    if (!place && !daily) return `${year}年${Number(month)}月`
    if (!place && daily) return monthlyDailyName(year, month, '')
    return composeTripName(place, year, month, daily)
  }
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
