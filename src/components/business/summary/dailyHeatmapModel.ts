/**
 * @file 日常账本 · 单月日历热力图数据
 * @description 按天聚合支出或收入；极淡薄荷绿色阶与日历格子生成。
 */
import type { Expense } from '@/types'
import { filterByTransactionType } from '@/components/business/summary/summaryModel'

/** 热力 / 每日 / 构成：支出或收入口径 */
export type MoneyMode = 'expense' | 'income'

export type DailyHeatmapData = {
  /** ISO 日 → 当日合计 */
  byDay: Record<string, number>
  /** 主币种（取末笔，缺省 CNY） */
  currency: string
  /** 账单最常出现的年月，作初始视图 */
  initialYear: number
  initialMonth: number
}

/** @description 本地今天 YYYY-MM-DD */
export function localTodayIso(): string {
  const now = new Date()
  return toIsoDay(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

/** @description 拼 YYYY-MM-DD */
export function toIsoDay(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * @description 从账单推断初始展示月份（最常见 YYYY-MM）
 */
export function resolveInitialMonth(expenses: Expense[]): {
  year: number
  month: number
} {
  const tallies = new Map<string, number>()
  for (const row of expenses) {
    const key = row.date.slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(key)) continue
    tallies.set(key, (tallies.get(key) ?? 0) + 1)
  }
  let best = ''
  let bestCount = -1
  for (const [key, count] of tallies) {
    if (count > bestCount) {
      best = key
      bestCount = count
    }
  }
  if (!best) {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() + 1 }
  }
  const [yText, mText] = best.split('-')
  return { year: Number(yText), month: Number(mText) }
}

/**
 * @description 按天聚合金额；mode=income 只计收入，否则只计支出。
 */
export function buildDailyMoneyHeatmap(
  expenses: Expense[],
  mode: MoneyMode = 'expense',
): DailyHeatmapData {
  const scoped = filterByTransactionType(expenses, mode)
  const { year: initialYear, month: initialMonth } = resolveInitialMonth(
    scoped.length > 0 ? scoped : expenses,
  )
  const byDay: Record<string, number> = {}
  let currency = 'CNY'
  for (const row of scoped) {
    const iso = row.date.slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue
    byDay[iso] = (byDay[iso] ?? 0) + (Number(row.amount) || 0)
    if (row.currency?.trim()) currency = row.currency.trim()
  }
  return { byDay, currency, initialYear, initialMonth }
}

/** @description 兼容旧调用：按天聚合支出 */
export function buildDailyExpenseHeatmap(expenses: Expense[]): DailyHeatmapData {
  return buildDailyMoneyHeatmap(expenses, 'expense')
}

/**
 * @description 单日支出 → 半透明薄荷绿（透气、数字仍清晰）
 */
export function heatCellClass(amount: number): string {
  if (amount <= 0) return 'bg-gray-50/80 text-[#c4c0ba]'
  if (amount <= 200) return 'bg-[#dcfce7]/55 text-[#64748b]'
  if (amount <= 800) return 'bg-[#bbf7d0]/50 text-[#475569]'
  return 'bg-[#86efac]/45 text-[#334155]'
}

/**
 * @description 选中日支出金额文字色，与格子薄荷绿呼应
 */
export function heatAmountTextClass(amount: number): string {
  if (amount <= 0) return 'text-[#94a3b8]'
  if (amount <= 200) return 'text-emerald-500/80'
  if (amount <= 800) return 'text-emerald-600/85'
  return 'text-emerald-700/80'
}

/**
 * @description 拆「10月」「1日」方便日期数字略放大
 */
export function formatHeatDayParts(isoDay: string): {
  monthText: string
  dayText: string
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay)
  if (!match) return null
  return {
    monthText: `${Number(match[2])}月`,
    dayText: `${Number(match[3])}日`,
  }
}

/**
 * @description 生成单月日历格子：null = 月初空白占位；数字 = 日
 */
export function buildMonthCells(
  year: number,
  month: number,
): Array<number | null> {
  const firstDow = new Date(year, month - 1, 1).getDay()
  const daysInMonth = new Date(year, month, 0).getDate()
  const cells: Array<number | null> = []
  for (let i = 0; i < firstDow; i += 1) cells.push(null)
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(day)
  return cells
}

/**
 * @description 「11月10日」
 */
export function formatHeatDayLabel(isoDay: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay)
  if (!match) return isoDay
  return `${Number(match[2])}月${Number(match[3])}日`
}

export const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'] as const
