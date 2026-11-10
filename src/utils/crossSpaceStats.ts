/**
 * @file 跨账本全局统计 · 前端折算
 * @description
 * 服务端已按币种聚合；此处仅用本地汇率表折成基准币，生成环形图与月度折线数据。
 */
import type { CrossSpaceServerPayload } from '@/api/stats/crossSpace'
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

/** 折线行：month 为 X 轴文案，其余键为 spaceId → 金额 */
export type CrossSpaceTrendRow = {
  month: string
  label: string
} & Record<string, string | number>

export type CrossSpaceStatsResult = {
  pie: CrossSpacePieRow[]
  trend: CrossSpaceTrendRow[]
  series: CrossSpaceSeries[]
  /** 各账本支出折算后合计（基准币） */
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

/**
 * @description 按币种 map 折算到基准币；缺任一汇率则跳过该币种并打标
 */
export function sumCurrencyMapToBase(
  byCurrency: Record<string, number> | null | undefined,
  baseCurrency: string,
  rates: Record<string, number>,
): { total: number; skipped: boolean } {
  let total = 0
  let skipped = false
  if (!byCurrency) return { total: 0, skipped: false }
  for (const [code, amount] of Object.entries(byCurrency)) {
    const n = Number(amount)
    if (!Number.isFinite(n) || n === 0) continue
    const converted = convertToBase(n, code, baseCurrency, rates)
    if (converted == null) {
      skipped = true
      continue
    }
    total += converted
  }
  return { total, skipped }
}

/** @description YYYY-MM → `5月` / `26年5月` */
export function formatTrendMonthLabel(monthKey: string, now = new Date()): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey)
  if (!match) return monthKey
  const year = Number(match[1])
  const month = Number(match[2])
  if (year === now.getFullYear()) return `${month}月`
  return `${String(year).slice(2)}年${month}月`
}

/**
 * @description 生成连续月份键（含起止月），填补无账单的空月
 */
export function enumerateMonthKeys(startDate: string, endDate: string): string[] {
  const start = startDate.slice(0, 7)
  const end = endDate.slice(0, 7)
  if (!/^\d{4}-\d{2}$/.test(start) || !/^\d{4}-\d{2}$/.test(end)) return []
  const out: string[] = []
  let [y, m] = start.split('-').map(Number)
  const [ey, em] = end.split('-').map(Number)
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
    if (out.length > 36) break
  }
  return out
}

export type SpaceMeta = { spaceId: string; name: string }

/**
 * @description 服务端聚合 JSON + 汇率 → 环形占比 + 月度折线
 */
export function aggregateCrossSpaceFromServer(
  payload: CrossSpaceServerPayload,
  metas: SpaceMeta[],
  baseCurrency: string,
  rates: Record<string, number>,
): CrossSpaceStatsResult {
  const metaById = new Map(metas.map((item) => [item.spaceId, item.name]))
  const orderedIds = metas.map((item) => item.spaceId)
  const rowById = new Map(payload.spaces.map((row) => [row.spaceId, row]))

  const series: CrossSpaceSeries[] = orderedIds.map((spaceId, index) => ({
    spaceId,
    name: metaById.get(spaceId) || spaceId,
    color: colorAt(index),
  }))

  let skippedMissingRate = false
  const totals = new Map<string, number>()

  for (const item of series) {
    const row = rowById.get(item.spaceId)
    const { total, skipped } = sumCurrencyMapToBase(
      row?.expenseByCurrency,
      baseCurrency,
      rates,
    )
    if (skipped) skippedMissingRate = true
    totals.set(item.spaceId, total)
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

  const monthKeys = enumerateMonthKeys(payload.startDate, payload.endDate)
  const monthMaps = new Map<string, Map<string, number>>()
  for (const item of series) {
    const row = rowById.get(item.spaceId)
    for (const bucket of row?.monthlyExpense ?? []) {
      const { total, skipped } = sumCurrencyMapToBase(
        bucket.byCurrency,
        baseCurrency,
        rates,
      )
      if (skipped) skippedMissingRate = true
      if (!monthMaps.has(bucket.month)) monthMaps.set(bucket.month, new Map())
      monthMaps.get(bucket.month)!.set(item.spaceId, total)
    }
  }

  const trend: CrossSpaceTrendRow[] = monthKeys.map((month) => {
    const row: CrossSpaceTrendRow = {
      month,
      label: formatTrendMonthLabel(month),
    }
    const bucket = monthMaps.get(month)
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
