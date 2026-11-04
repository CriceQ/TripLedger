/**
 * @file trips.ts — 账单归到哪一次行程
 * @description
 * 把单条账单收成行程卡片所需的标题、时段和省份。
 * 用户写过行程名时按名字归组；没写时按「地点 + 年月」自动归组，同城不同月不会并成一趟。
 */
import { resolveLocation } from './data/cities'
import type { Expense } from './types'

/** 行程列表上的一张卡片。named 区分「用户命名」和「按地点月份自动归组」。 */
export type TripView = {
  id: string
  title: string
  headline: string
  period: string
  named: boolean
  province: string
}

function monthParts(date: string) {
  const match = /^(\d{4})-(\d{2})/.exec(date)
  // 日期缺失或格式不对时仍给一个稳定分组键，避免抛错，也避免散落成无数单条。
  if (!match) return { key: 'unknown', label: '日期不详' }
  // Number 去掉月份前导 0，文案用「3月」而不是「03月」。
  return { key: `${match[1]}-${match[2]}`, label: `${match[1]}年${Number(match[2])}月` }
}

/**
 * @description 从一条账单推出它所属行程的展示信息。
 * @param expense 账单。tripName 为空则退回地点 + 月份的自动行程。
 * @returns 行程视图。有名字时 id 为 `name:` 前缀，跨月仍是同一趟；自动行程 id 为 `auto:地点:年月`，按月拆开。省份解析不到时为「其他」。
 */
export function tripOf(expense: Expense): TripView {
  const place = resolveLocation(expense.location)
  // 城市词典没命中时退回用户原始地点，再不行才用行程名，最后才是「未填写」。
  const city = place.city || expense.location.trim()
  const province = place.province || '其他'
  const named = expense.tripName?.trim() ?? ''

  const month = monthParts(expense.date)
  const label = city || named || '未填写'

  if (named) {
    return {
      // name: 前缀和自动行程的 auto: 分开，避免用户起的名字碰巧等于「地点 年月」时撞 id。
      id: `name:${named}`,
      title: named,
      headline: label,
      period: month.label,
      named: true,
      province,
    }
  }

  return {
    id: `auto:${label}:${month.key}`,
    title: `${label} ${month.label}`,
    headline: label,
    period: month.label,
    named: false,
    province,
  }
}
