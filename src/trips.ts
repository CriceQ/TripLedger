import { resolveLocation } from './data/cities'
import type { Expense } from './types'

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
  if (!match) return { key: 'unknown', label: '日期不详' }
  return { key: `${match[1]}-${match[2]}`, label: `${match[1]}年${Number(match[2])}月` }
}

export function tripOf(expense: Expense): TripView {
  const place = resolveLocation(expense.location)
  const city = place.city || expense.location.trim()
  const province = place.province || '其他'
  const named = expense.tripName?.trim() ?? ''

  const month = monthParts(expense.date)
  const label = city || named || '未填写'

  if (named) {
    return {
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


