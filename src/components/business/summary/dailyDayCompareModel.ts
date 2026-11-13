/**
 * @file 日常账本 · 每日金额对比数据
 * @description 严格按全局 dateRange 逐日生成序列；零日占位、TopN 金额标签。
 * 优先吃服务端 heatData（与日历同源），无则回落本地明细聚合。
 */
import type { Expense } from '@/types'
import {
  buildDailyMoneyHeatmap,
  type DailyHeatmapData,
  type MoneyMode,
} from '@/components/business/summary/dailyHeatmapModel'
import {
  formatWeekDayLabel,
  formatWeekSpanLabel,
  isDateInRange,
  listIsoDaysInRange,
  listIsoWeeksOverlapping,
  parseIsoDay,
  previousIsoWeek,
  type DateRange,
} from '@/utils/dailyLedger'

export type DayCompareRow = {
  /** YYYY-MM-DD */
  key: string
  /** X 轴「5」或「11/5」 */
  label: string
  /** 真实支出 */
  amount: number
  /** 柱高（零日用 stub） */
  barValue: number
  currency: string
  /** 是否本月支出 Top N（用于 LabelList） */
  showLabel: boolean
}

/**
 * @description 用已有按日 map 生成柱图行（服务端 / 本地共用）。
 */
function buildRowsFromByDay(
  byDay: Record<string, number>,
  currency: string,
  range: Pick<DateRange, 'start' | 'end'>,
  topLabelCount: number,
  fallbackYear: number,
  fallbackMonth: number,
): {
  rows: DayCompareRow[]
  year: number
  month: number
  currency: string
  peakDay: string
} {
  const days = listIsoDaysInRange(range)
  const start = parseIsoDay(range.start)
  const end = parseIsoDay(range.end)
  const crossMonth =
    !!start &&
    !!end &&
    (start.year !== end.year || start.month !== end.month)

  const amounts = days.map((key) => byDay[key] ?? 0)
  const maxExpense = Math.max(0, ...amounts)
  const stub = maxExpense > 0 ? Math.max(maxExpense * 0.03, 1) : 1

  // TopN 按金额去重后取前几名，柱顶 LabelList 只标这些，避免挤成一团
  const sortedUnique = [...new Set(amounts.filter((n) => n > 0))].sort(
    (a, b) => b - a,
  )
  const topSet = new Set(sortedUnique.slice(0, topLabelCount))

  const rows: DayCompareRow[] = []
  let peakDay = days[0] ?? range.start
  let peakAmount = -1

  for (const key of days) {
    const amount = byDay[key] ?? 0
    if (amount > peakAmount) {
      peakAmount = amount
      peakDay = key
    }
    const parsed = parseIsoDay(key)
    const label = crossMonth
      ? `${parsed?.month ?? ''}/${parsed?.day ?? ''}`
      : String(parsed?.day ?? '')
    rows.push({
      key,
      label,
      amount,
      barValue: amount > 0 ? amount : stub,
      currency,
      showLabel: amount > 0 && topSet.has(amount),
    })
  }

  return {
    rows,
    year: start?.year ?? fallbackYear,
    month: start?.month ?? fallbackMonth,
    currency,
    peakDay,
  }
}

export type WeekCompareRow = DayCompareRow & {
  /** 该 ISO 周的周日 */
  end: string
  /** 图表下方的完整区间，如 `11.09-11.15` */
  spanLabel: string
}

/**
 * @description 按 ISO 周聚合。不画还没开始的周，并在最前多补已经过去的一周。
 * 金额只加总落在 dateRange 内的天。
 */
export function buildWeekCompareRows(
  expenses: readonly Expense[],
  range: Pick<DateRange, 'start' | 'end'>,
  mode: MoneyMode = 'expense',
  heatData?: DailyHeatmapData | null,
  expectedTotal?: number | null,
  todayIso?: string,
): { rows: WeekCompareRow[]; currency: string } {
  const { rows: days, currency } = buildDayCompareRowsInRange(
    expenses,
    range,
    0,
    mode,
    heatData,
    expectedTotal,
  )
  const today = (todayIso || range.end).slice(0, 10)
  const started = listIsoWeeksOverlapping(range).filter(
    (week) => week.start <= today,
  )
  const lead = started[0] ? previousIsoWeek(started[0].start) : null
  const weeks =
    lead && lead.start <= today && lead.start < started[0].start
      ? [lead, ...started]
      : started
  const rows: WeekCompareRow[] = []

  for (const week of weeks) {
    let amount = 0
    let rowCurrency = currency
    for (const day of days) {
      if (day.key < range.start || day.key > range.end) continue
      if (day.key < week.start || day.key > week.end) continue
      amount += day.amount
      if (day.currency) rowCurrency = day.currency
    }
    rows.push({
      key: week.start,
      end: week.end,
      label: formatWeekDayLabel(week.start),
      spanLabel: formatWeekSpanLabel(week.start, week.end),
      amount,
      barValue: amount > 0 ? amount : 0,
      currency: rowCurrency,
      showLabel: false,
    })
  }

  return { rows, currency }
}

/**
 * @description 区间内按日金额之和（只计真实 amount，不含零日 stub 柱高）。
 */
export function sumDayCompareAmounts(rows: readonly DayCompareRow[]): number {
  return rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
}

/** 顶部大盘与柱图允许的最大误差（分位浮点） */
const TOTAL_EPS = 0.02

/**
 * @description 按全局时间范围生成每日对比行（唯一合法入口）。
 * heatData 优先：与日历共用服务端按日聚合，避免明细未回时柱图变平。
 * 若传入 expectedTotal 且热力日加总对不上，改用本地明细，避免「柱和不等于大盘」。
 */
export function buildDayCompareRowsInRange(
  expenses: readonly Expense[],
  range: Pick<DateRange, 'start' | 'end'>,
  topLabelCount = 3,
  mode: MoneyMode = 'expense',
  heatData?: DailyHeatmapData | null,
  expectedTotal?: number | null,
): {
  rows: DayCompareRow[]
  year: number
  month: number
  currency: string
  peakDay: string
} {
  const fromLocal = () => {
    const scoped = expenses.filter((row) => isDateInRange(row.date, range))
    const data = buildDailyMoneyHeatmap([...scoped], mode)
    return buildRowsFromByDay(
      data.byDay,
      data.currency,
      range,
      topLabelCount,
      data.initialYear,
      data.initialMonth,
    )
  }

  if (heatData) {
    const fromHeat = buildRowsFromByDay(
      heatData.byDay,
      heatData.currency,
      range,
      topLabelCount,
      heatData.initialYear,
      heatData.initialMonth,
    )
    if (
      expectedTotal == null ||
      !Number.isFinite(expectedTotal) ||
      Math.abs(sumDayCompareAmounts(fromHeat.rows) - expectedTotal) <= TOTAL_EPS
    ) {
      return fromHeat
    }
    // 热力与大盘不一致：本地明细若更接近则用之，否则仍保留热力（明细可能未回全）
    const local = fromLocal()
    const heatGap = Math.abs(
      sumDayCompareAmounts(fromHeat.rows) - expectedTotal,
    )
    const localGap = Math.abs(sumDayCompareAmounts(local.rows) - expectedTotal)
    return localGap + TOTAL_EPS < heatGap ? local : fromHeat
  }

  return fromLocal()
}

/**
 * @deprecated 请用 buildDayCompareRowsInRange
 */
export function buildDayCompareRows(
  expenses: readonly Expense[],
  topLabelCount = 3,
  mode: MoneyMode = 'expense',
): {
  rows: DayCompareRow[]
  year: number
  month: number
  currency: string
  peakDay: string
} {
  const data = buildDailyMoneyHeatmap([...expenses], mode)
  const { initialYear: year, initialMonth: month } = data
  const lastDay = new Date(year, month, 0).getDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  return buildDayCompareRowsInRange(
    expenses,
    {
      start: `${year}-${pad(month)}-01`,
      end: `${year}-${pad(month)}-${pad(lastDay)}`,
    },
    topLabelCount,
    mode,
  )
}

/** @description 「11月5日」 */
export function formatDayCompareLabel(isoDay: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay)
  if (!match) return isoDay
  return `${Number(match[2])}月${Number(match[3])}日`
}

/**
 * @description Y 轴金额缩写：≥1000 → `1k` / `2.5k`；否则原样整数。
 */
export function formatDayAxisTick(value: number): string {
  if (!Number.isFinite(value)) return ''
  if (value >= 1000) {
    const k = Math.round((value / 1000) * 10) / 10
    return `${parseFloat(k.toFixed(1))}k`
  }
  return String(Math.round(value))
}
