/**
 * @file 跨账本全局统计纯聚合
 * @description
 * 将近半年多账本账单折算到基准币：环形按账本占比，折线按固定六分类透视。
 * 颜色按账本顺序循环马卡龙色，pie / line / legend 共用同一绑定。
 */
import { CATEGORIES, type Category, type Expense } from '@/types'
import { convertToBase } from '@/utils/fx'

/** 马卡龙色板：与分类图同系，按账本下标循环 */
export const CROSS_SPACE_COLORS = [
  '#bae6fd',
  '#bbf7d0',
  '#fecdd3',
  '#e9d5ff',
  '#fef08a',
  '#e2e8f0',
] as const

export type SpaceExpenseBundle = {
  spaceId: string
  name: string
  expenses: Expense[]
}

export type CrossSpaceSeries = {
  spaceId: string
  name: string
  color: string
}

export type CrossSpacePieRow = {
  spaceId: string
  name: string
  total: number
  percent: number
  color: string
}

/** 折线行：category 为 X 轴，其余键为 spaceId → 金额 */
export type CrossSpaceTrendRow = {
  category: string
} & Record<string, string | number>

export type CrossSpaceStatsResult = {
  pie: CrossSpacePieRow[]
  trend: CrossSpaceTrendRow[]
  series: CrossSpaceSeries[]
  /** 各账本折算后合计（基准币） */
  grandTotal: number
  skippedMissingRate: boolean
  isEmpty: boolean
}

/**
 * @description 近 N 个自然月起点（含当月）的 YYYY-MM-01
 */
export function monthCutoffIso(monthsBack = 6): string {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth() - (monthsBack - 1), 1)
  const y = start.getFullYear()
  const m = String(start.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}-01`
}

function colorAt(index: number): string {
  return CROSS_SPACE_COLORS[index % CROSS_SPACE_COLORS.length]
}

function resolveCategory(raw: string): Category {
  return (CATEGORIES as readonly string[]).includes(raw)
    ? (raw as Category)
    : '其他'
}

/**
 * @description 多账本账单 → 环形占比 + 按分类透视；缺汇率的笔跳过并打标
 */
export function aggregateCrossSpaceStats(
  bundles: SpaceExpenseBundle[],
  baseCurrency: string,
  rates: Record<string, number>,
): CrossSpaceStatsResult {
  const series: CrossSpaceSeries[] = bundles.map((bundle, index) => ({
    spaceId: bundle.spaceId,
    name: bundle.name,
    color: colorAt(index),
  }))

  let skippedMissingRate = false
  const totals = new Map<string, number>()
  /** category → spaceId → amount */
  const byCategory = new Map<Category, Map<string, number>>()
  for (const category of CATEGORIES) {
    byCategory.set(category, new Map())
  }

  for (const bundle of bundles) {
    let spaceTotal = 0
    for (const expense of bundle.expenses) {
      const converted = convertToBase(
        expense.amount,
        expense.currency,
        baseCurrency,
        rates,
      )
      if (converted == null) {
        skippedMissingRate = true
        continue
      }
      spaceTotal += converted
      const category = resolveCategory(String(expense.category ?? ''))
      const bucket = byCategory.get(category)
      if (!bucket) continue
      bucket.set(
        bundle.spaceId,
        (bucket.get(bundle.spaceId) ?? 0) + converted,
      )
    }
    totals.set(bundle.spaceId, spaceTotal)
  }

  const grand = [...totals.values()].reduce((sum, n) => sum + n, 0)
  const pie: CrossSpacePieRow[] = series.map((item) => {
    const total = totals.get(item.spaceId) ?? 0
    return {
      spaceId: item.spaceId,
      name: item.name,
      total,
      percent: grand > 0 ? (total / grand) * 100 : 0,
      color: item.color,
    }
  })

  const trend: CrossSpaceTrendRow[] = CATEGORIES.map((category) => {
    const row: CrossSpaceTrendRow = { category }
    const bucket = byCategory.get(category)
    for (const item of series) {
      row[item.spaceId] = bucket?.get(item.spaceId) ?? 0
    }
    return row
  })

  return {
    pie,
    trend,
    series,
    grandTotal: grand,
    skippedMissingRate,
    isEmpty: grand <= 0,
  }
}
