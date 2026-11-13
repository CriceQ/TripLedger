/**
 * @file 日常账本 · 占位行程与全局时间范围
 * @description
 * 日常账单 PB 仍需 tripName（必填），统一挂到隐藏占位名「日常」；
 * 全局 dateRange 是图表与流水的唯一过滤依据。
 */

/** 日常账本隐藏占位行程名（不在 UI 展示为「行程」） */
export const DAILY_LEDGER_TRIP_NAME = '日常'

/** 自定义区间最多跨越的自然月数（含起止月）；兼容旧校验 */
export const DATE_RANGE_MAX_MONTHS = 24

/** 自定义区间最多跨度（结束 − 起始的天数，不含两端同日的 0） */
export const DATE_RANGE_MAX_DAYS = 730

/** 年份滚轮最早可选年（再往前仍可扩展；默认从 1970） */
export const DATE_RANGE_YEAR_MIN = 1970

export type DateRange = {
  /** YYYY-MM-DD 含当日 */
  start: string
  /** YYYY-MM-DD 含当日 */
  end: string
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** @description 本地 ISO 日 */
export function toLocalIsoDay(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** @description 解析 YYYY-MM-DD；非法返回 null */
export function parseIsoDay(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.slice(0, 10))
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

/** @description 某年某月的整月闭区间 */
export function rangeForYearMonth(year: number, month: number): DateRange {
  const start = new Date(year, month - 1, 1)
  const end = new Date(year, month, 0)
  return {
    start: toLocalIsoDay(start),
    end: toLocalIsoDay(end),
  }
}

/** @description 默认：当前自然月 */
export function rangeThisMonth(now = new Date()): DateRange {
  return rangeForYearMonth(now.getFullYear(), now.getMonth() + 1)
}

/** @description 某年整年闭区间：1/1～12/31 */
export function rangeForYear(year: number): DateRange {
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`,
  }
}

/** @description 日常首页默认：当前整年 */
export function rangeThisYear(now = new Date()): DateRange {
  return rangeForYear(now.getFullYear())
}

/**
 * @description 近 N 个自然月：从「当前月往前 N-1 月」的 1 号到今天（含）。
 * 例：今天 11/10、N=3 → 9/1～11/10。
 */
export function rangeLastMonths(months: number, now = new Date()): DateRange {
  const count = Math.max(1, Math.floor(months))
  const start = new Date(now.getFullYear(), now.getMonth() - (count - 1), 1)
  return {
    start: toLocalIsoDay(start),
    end: toLocalIsoDay(now),
  }
}

/** @description 账单日是否落在闭区间内 */
export function isDateInRange(
  isoDate: string,
  range: Pick<DateRange, 'start' | 'end'>,
): boolean {
  const day = isoDate.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  return day >= range.start && day <= range.end
}

/** @description 年月序数，便于算跨度 */
export function yearMonthIndex(isoDay: string): number {
  const parsed = parseIsoDay(isoDay)
  if (!parsed) return 0
  return parsed.year * 12 + parsed.month
}

/**
 * @description 闭区间覆盖的自然月数（含起止月）。
 * 例：2024-01-15～2024-03-01 → 3
 */
export function inclusiveMonthSpan(range: Pick<DateRange, 'start' | 'end'>): number {
  return Math.max(
    0,
    yearMonthIndex(range.end) - yearMonthIndex(range.start) + 1,
  )
}

/** @description 是否超过两年查询上限（按自然月，兼容旧调用） */
export function exceedsMaxDateRange(
  range: Pick<DateRange, 'start' | 'end'>,
  maxMonths = DATE_RANGE_MAX_MONTHS,
): boolean {
  return inclusiveMonthSpan(range) > maxMonths
}

/**
 * @description 自定义模式：结束 − 起始天数是否超过上限（默认 730）。
 * 同日差 0；隔一天差 1。导出与自定义筛选用同一上限，防整本/超长区间 OOM。
 */
export function exceedsMaxDaySpan(
  range: Pick<DateRange, 'start' | 'end'>,
  maxDays = DATE_RANGE_MAX_DAYS,
): boolean {
  const a = parseIsoDay(range.start)
  const b = parseIsoDay(range.end)
  if (!a || !b) return true
  const start = new Date(a.year, a.month - 1, a.day)
  const end = new Date(b.year, b.month - 1, b.day)
  const diff = Math.round((end.getTime() - start.getTime()) / 86_400_000)
  return diff > maxDays
}

/**
 * @description 导出是否允许该闭区间（默认不超过 2 年 / 730 天差）。
 */
export function allowsExportSpan(
  range: Pick<DateRange, 'start' | 'end'>,
): boolean {
  if (!range.start || !range.end) return false
  if (range.start > range.end) return false
  return !exceedsMaxDaySpan(range)
}

/** @description 起止是否落在同一自然月 */
export function isSingleCalendarMonth(
  range: Pick<DateRange, 'start' | 'end'>,
): boolean {
  const a = parseIsoDay(range.start)
  const b = parseIsoDay(range.end)
  if (!a || !b) return false
  return a.year === b.year && a.month === b.month
}

/** @description 是否完整自然年（1/1～12/31） */
export function isFullCalendarYear(
  range: Pick<DateRange, 'start' | 'end'>,
): boolean {
  const a = parseIsoDay(range.start)
  const b = parseIsoDay(range.end)
  if (!a || !b) return false
  return (
    a.year === b.year &&
    a.month === 1 &&
    a.day === 1 &&
    b.month === 12 &&
    b.day === 31
  )
}

/**
 * @description 统计卡结余标题：随全局时间筛选变「本月 / 本年 / 区间」。
 * 与筛选 Sheet 的单月 / 整年 / 自定义三档对齐。
 */
export function dailyBalanceTitle(
  range: Pick<DateRange, 'start' | 'end'>,
): string {
  if (isFullCalendarYear(range)) return '本年结余'
  if (isSingleCalendarMonth(range)) return '本月结余'
  return '区间结余'
}

/** @description 选中某一天时的结余标题，如「11月10日结余」 */
export function dailyDayBalanceTitle(isoDay: string): string {
  const parsed = parseIsoDay(isoDay)
  if (!parsed) return '当日结余'
  return `${parsed.month}月${parsed.day}日结余`
}

export type DailyDayHero = {
  title: string
  /** 大字：当日无收入时为支出正数，有收入时为结余（可负） */
  amount: number
}

/**
 * @description 按日大盘：收入为 0 时改展示纯支出，避免每天都是赤字。
 * 收入大于 0 时仍是「结余 = 收入 − 支出」。
 */
export function dailyDayHero(
  isoDay: string,
  income: number,
  expense: number,
): DailyDayHero {
  const parsed = parseIsoDay(isoDay)
  const prefix = parsed ? `${parsed.month}月${parsed.day}日` : '当日'
  if (income > 0) {
    return { title: `${prefix}结余`, amount: income - expense }
  }
  return { title: `${prefix}支出`, amount: Math.abs(expense) }
}

/** @description 给定周一，返回紧挨着的上一周 */
export function previousIsoWeek(
  mondayIso: string,
): { start: string; end: string } | null {
  const parsed = parseIsoDay(mondayIso.slice(0, 10))
  if (!parsed) return null
  const prev = new Date(parsed.year, parsed.month - 1, parsed.day - 1)
  return isoWeekContaining(toLocalIsoDay(prev))
}

/** @description 本周 / 上周 / 更早一周的结余标题 */
export function weekBalanceTitle(weekStart: string, todayIso: string): string {
  const current = isoWeekContaining(todayIso)
  if (current && weekStart === current.start) return '本周结余'
  const last = current ? previousIsoWeek(current.start) : null
  if (last && weekStart === last.start) return '上周结余'
  const week = isoWeekContaining(weekStart)
  if (!week) return '该周结余'
  return `${formatWeekSpanLabel(week.start, week.end)}结余`
}

/** @description 点中某一周：本周、上周用相对称呼，更早的周用日期 */
export function dailyWeekHero(
  income: number,
  expense: number,
  weekStart: string,
  todayIso: string,
): DailyDayHero {
  return {
    title: weekBalanceTitle(weekStart, todayIso),
    amount: income - expense,
  }
}

/** @description 周一短标签，如 `10.26` */
export function formatWeekDayLabel(isoDay: string): string {
  const parsed = parseIsoDay(isoDay)
  if (!parsed) return isoDay
  return `${parsed.month}.${pad2(parsed.day)}`
}

/** @description 完整一周，如 `11.09-11.15` */
export function formatWeekSpanLabel(startIso: string, endIso: string): string {
  return `${formatWeekDayLabel(startIso)}-${formatWeekDayLabel(endIso)}`
}

/**
 * @description 切到按周时的默认周。
 * 今天在筛选区间内则选包含今天的那一周；否则不预选，大盘保持整段结余。
 */
export function defaultInsightWeek(
  range: Pick<DateRange, 'start' | 'end'>,
  todayIso: string,
): { start: string; end: string } | null {
  if (!isDateInRange(todayIso, range)) return null
  return isoWeekContaining(todayIso)
}

/**
 * @description 含某日的 ISO 周：周一至周日。
 * 2026-11-01 是周日，所在周为 2026-10-26～2026-11-01。
 */
export function isoWeekContaining(
  isoDay: string,
): { start: string; end: string } | null {
  const parsed = parseIsoDay(isoDay.slice(0, 10))
  if (!parsed) return null
  const date = new Date(parsed.year, parsed.month - 1, parsed.day)
  const sinceMonday = date.getDay() === 0 ? 6 : date.getDay() - 1
  const monday = new Date(date)
  monday.setDate(date.getDate() - sinceMonday)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  return { start: toLocalIsoDay(monday), end: toLocalIsoDay(sunday) }
}

/** @description 与闭区间有交集的 ISO 周，按周一排序，标签用完整周一至周日 */
export function listIsoWeeksOverlapping(
  range: Pick<DateRange, 'start' | 'end'>,
): { start: string; end: string }[] {
  const first = isoWeekContaining(range.start)
  const last = isoWeekContaining(range.end)
  if (!first || !last) return []
  const weeks: { start: string; end: string }[] = []
  let monday = first.start
  while (monday <= last.start) {
    const week = isoWeekContaining(monday)
    if (!week) break
    weeks.push(week)
    const sunday = parseIsoDay(week.end)
    if (!sunday) break
    const next = new Date(sunday.year, sunday.month - 1, sunday.day + 1)
    const nextMonday = toLocalIsoDay(next)
    if (nextMonday <= monday) break
    monday = nextMonday
  }
  return weeks
}

/** @description 把按日 map 里落在闭区间内的金额加总 */
export function sumIsoMapInRange(
  byDay: Record<string, number> | undefined,
  start: string,
  end: string,
): number {
  if (!byDay) return 0
  let total = 0
  for (const [iso, amount] of Object.entries(byDay)) {
    if (iso >= start && iso <= end) total += Number(amount) || 0
  }
  return total
}

/**
 * @description 进入「按日」且尚未选中时的默认日。
 * 今天落在当前展示月（区间起始月）内则用今天；跨月则用该月在区间内的第一天。
 */
export function defaultInsightDay(
  range: Pick<DateRange, 'start' | 'end'>,
  todayIso: string,
): string {
  const start = parseIsoDay(range.start)
  if (!start) return ''
  const today = parseIsoDay(todayIso)
  const todayInShownMonth = Boolean(
    today &&
      today.year === start.year &&
      today.month === start.month &&
      isDateInRange(todayIso, range),
  )
  if (todayInShownMonth) return todayIso.slice(0, 10)
  const monthFirst = `${start.year}-${pad2(start.month)}-01`
  if (isDateInRange(monthFirst, range)) return monthFirst
  return range.start.slice(0, 10)
}

/**
 * @description 统计卡收入大数字标题：同样跟筛选档位走。
 */
export function dailyIncomeTitle(
  range: Pick<DateRange, 'start' | 'end'>,
): string {
  if (isFullCalendarYear(range)) return '本年总收入'
  if (isSingleCalendarMonth(range)) return '本月总收入'
  return '区间总收入'
}

/**
 * @description 闭区间天数（含起止日）。
 * 例：同日 → 1；1/1～1/31 → 31
 */
export function inclusiveDaySpan(
  range: Pick<DateRange, 'start' | 'end'>,
): number {
  const a = parseIsoDay(range.start)
  const b = parseIsoDay(range.end)
  if (!a || !b) return 0
  const start = new Date(a.year, a.month - 1, a.day)
  const end = new Date(b.year, b.month - 1, b.day)
  const diff = Math.round((end.getTime() - start.getTime()) / 86_400_000)
  return Math.max(0, diff + 1)
}

/**
 * @description 跨度 ≤31 天才允许日历/每日图（防 365 柱卡死）。
 */
export function allowsDayCharts(
  range: Pick<DateRange, 'start' | 'end'>,
): boolean {
  return inclusiveDaySpan(range) <= 31
}

/** @description 区间内全部自然月键 YYYY-MM（旧→新） */
export function listMonthKeysInRange(
  range: Pick<DateRange, 'start' | 'end'>,
): string[] {
  const start = parseIsoDay(range.start)
  const end = parseIsoDay(range.end)
  if (!start || !end) return []
  const keys: string[] = []
  let year = start.year
  let month = start.month
  while (year < end.year || (year === end.year && month <= end.month)) {
    keys.push(`${year}-${pad2(month)}`)
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
  return keys
}

/** @description 区间内逐日 ISO（含起止） */
export function listIsoDaysInRange(
  range: Pick<DateRange, 'start' | 'end'>,
): string[] {
  const start = parseIsoDay(range.start)
  const end = parseIsoDay(range.end)
  if (!start || !end) return []
  const days: string[] = []
  const cursor = new Date(start.year, start.month - 1, start.day)
  const last = new Date(end.year, end.month - 1, end.day)
  while (cursor <= last) {
    days.push(toLocalIsoDay(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return days
}

/**
 * @description 顶栏文案：整年「2026年」；单月「2026年11月」；其余起止日
 */
export function formatDateRangeLabel(range: DateRange): string {
  if (isFullCalendarYear(range)) {
    const parsed = parseIsoDay(range.start)
    if (parsed) return `${parsed.year}年`
  }
  if (isSingleCalendarMonth(range)) {
    const parsed = parseIsoDay(range.start)
    if (parsed) return `${parsed.year}年${parsed.month}月`
  }
  return `${range.start} 至 ${range.end}`
}

/**
 * @description 年份滚轮可选项：当前年 → minYear（可无限往前扩展下限）。
 * 若 selectedYear 早于 minYear，自动下扩以包含选中年。
 */
export function buildDateRangeYearOptions(
  now = new Date(),
  minYear = DATE_RANGE_YEAR_MIN,
  selectedYear?: number,
): { value: string; label: string }[] {
  const current = now.getFullYear()
  const floor =
    selectedYear != null && selectedYear < minYear ? selectedYear : minYear
  const years: { value: string; label: string }[] = []
  for (let year = current; year >= floor; year -= 1) {
    years.push({ value: String(year), label: `${year}年` })
  }
  return years
}

/** @description 拼 YYYY-MM-DD；自动钳到当月合法日 */
export function composeIsoDay(year: number, month: number, day: number): string {
  const maxDay = new Date(year, month, 0).getDate()
  const safeDay = Math.min(Math.max(1, day), maxDay)
  return `${year}-${pad2(month)}-${pad2(safeDay)}`
}

/** @description 某月天数 */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

/** @description 规范起止：保证 start≤end */
export function normalizeDateRange(start: string, end: string): DateRange {
  if (start <= end) return { start, end }
  return { start: end, end: start }
}
