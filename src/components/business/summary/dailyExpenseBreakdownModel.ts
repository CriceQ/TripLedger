/**
 * @file 日常支出构成 · 纯数据工具
 * @description TopN 合并与 Recharts 点击载荷解析，供 DailyExpenseBreakdown 使用。
 */
import type { Category } from '@/types'

export type BreakdownRow = {
  category: Category
  total: number
}

export const BREAKDOWN_TOP_N = 5

/**
 * @description 取金额前 N 名；超出部分并入「其他」（若已有「其他」则累加）
 */
export function takeTopBreakdownRows(
  rows: BreakdownRow[],
  limit = BREAKDOWN_TOP_N,
): BreakdownRow[] {
  const sorted = [...rows].sort((a, b) => b.total - a.total)
  if (sorted.length <= limit) return sorted
  const head = sorted.slice(0, limit - 1)
  const restTotal = sorted.slice(limit - 1).reduce((sum, row) => sum + row.total, 0)
  if (restTotal <= 0) return head
  const otherIdx = head.findIndex((row) => row.category === '其他')
  if (otherIdx >= 0) {
    const next = [...head]
    next[otherIdx] = {
      category: '其他',
      total: next[otherIdx].total + restTotal,
    }
    return next.sort((a, b) => b.total - a.total)
  }
  return [...head, { category: '其他', total: restTotal }]
}

/**
 * @description 从 Recharts Pie onClick 载荷里取出分类名
 */
export function resolveCategoryName(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const row = data as {
    name?: unknown
    category?: unknown
    payload?: { name?: unknown; category?: unknown }
  }
  const raw =
    row.name ??
    row.category ??
    row.payload?.name ??
    row.payload?.category
  return typeof raw === 'string' && raw.trim() ? raw : null
}

export type TipPos = {
  x: number
  y: number
  /** 气泡在环的上方或下方，决定尖角朝向 */
  side: 'above' | 'below'
}

/** 图例/进度条点击时：固定停在圆环正上方（180 环） */
export const DEFAULT_TIP_POS: TipPos = { x: 90, y: 6, side: 'above' }

/** 压缩环（132）图例点击气泡锚点 */
export const COMPACT_TIP_POS: TipPos = { x: 66, y: 4, side: 'above' }

/**
 * @description 气泡锚点：默认圆环正上方，避开圆心「总支出」；
 * 色块在上半环时改到圆环正下方，避免顶出卡片。
 */
export function tipAnchorFromSector(data: {
  cx?: number
  cy?: number
  midAngle?: number
  outerRadius?: number
}): TipPos | undefined {
  if (
    typeof data.cx !== 'number' ||
    typeof data.cy !== 'number' ||
    typeof data.outerRadius !== 'number'
  ) {
    return undefined
  }
  const mid = typeof data.midAngle === 'number' ? data.midAngle : 0
  const normalized = ((mid % 360) + 360) % 360
  // Recharts：0° 在右侧，逆时针；约 45°~135° 为上半环
  const isUpper = normalized > 45 && normalized < 135
  const gap = 18
  if (isUpper) {
    return {
      x: data.cx,
      y: data.cy + data.outerRadius + gap,
      side: 'below',
    }
  }
  return {
    x: data.cx,
    y: Math.max(4, data.cy - data.outerRadius - gap - 28),
    side: 'above',
  }
}
