/**
 * @file 日常流水 · 按天分组
 * @description 将已加载账单按 YYYY-MM-DD 分组，并生成微信式日期表头文案与当日汇总。
 */
import type { Expense } from '@/types'
import {
  formatMonthKeyLabel,
  type MonthKey,
} from '@/utils/dailyFlow'
import { sortExpenses } from '@/utils/tripOverview'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** 本地日历日 → YYYY-MM-DD */
function toDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** 单日流水分区 */
export type FlowDaySection = {
  /** YYYY-MM-DD */
  dayKey: string
  monthKey: MonthKey
  expenses: Expense[]
  /** 当日支出合计（多币种直接加总，日常账本以 CNY 为主） */
  expenseSum: number
  /** 当日收入合计 */
  incomeSum: number
}

/**
 * @description 按日期分组（日序与账单序一致：新→旧）。
 */
export function buildFlowDaySections(
  expenses: readonly Expense[],
): FlowDaySection[] {
  const sorted = sortExpenses([...expenses])
  const buckets = new Map<string, Expense[]>()
  const order: string[] = []

  for (const row of sorted) {
    const dayKey = String(row.date ?? '').slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) continue
    if (!buckets.has(dayKey)) {
      buckets.set(dayKey, [])
      order.push(dayKey)
    }
    buckets.get(dayKey)!.push(row)
  }

  return order.map((dayKey) => {
    const rows = buckets.get(dayKey) ?? []
    let expenseSum = 0
    let incomeSum = 0
    for (const row of rows) {
      const amount = Number.isFinite(row.amount) ? row.amount : 0
      if (row.transactionType === 'income') incomeSum += amount
      else expenseSum += amount
    }
    return {
      dayKey,
      monthKey: dayKey.slice(0, 7),
      expenses: rows,
      expenseSum,
      incomeSum,
    }
  })
}

/**
 * @description 日期表头：`11月10日 今天` / `11月9日 昨天` / `11月8日`
 */
export function formatFlowDayLabel(dayKey: string, now = new Date()): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey)
  if (!match) return dayKey
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const base = `${month}月${day}日`

  const todayKey = toDayKey(now)
  if (dayKey === todayKey) return `${base} 今天`

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (dayKey === toDayKey(yesterday)) return `${base} 昨天`

  // 跨年时补年，避免和去年同月日混淆
  if (year !== now.getFullYear()) return `${year}年${base}`
  return base
}

/** @description 当日汇总：`出 24.00   入 0.00` */
export function formatFlowDayTotals(
  expenseSum: number,
  incomeSum: number,
): string {
  const out = (Number.isFinite(expenseSum) ? expenseSum : 0).toFixed(2)
  const inn = (Number.isFinite(incomeSum) ? incomeSum : 0).toFixed(2)
  return `出 ${out}   入 ${inn}`
}

/** @description 月份分割线文案：`—— 2026年10月 ——` */
export function formatFlowMonthDivider(monthKey: MonthKey): string {
  return `—— ${formatMonthKeyLabel(monthKey)} ——`
}
