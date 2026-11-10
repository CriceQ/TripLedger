/** 行程胶囊：城市 / 年月展示与同城筛选（无 UI） */
import { compareTripNamesByPeriodDesc } from '@/utils/tripCover'

export function tripCityLabel(name: string) {
  return (
    name
      .replace(/(\d{4}年\d{1,2}月)(日常)?\s*$/g, '')
      // 错误叠名时可能残留多段年月，再剥一轮
      .replace(/(\d{4}年\d{1,2}月)(日常)?\s*/g, '')
      .replace(/\|+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || name
  )
}

export function tripPeriodLabel(name: string): string | null {
  const match = name.trim().match(/(\d{4}年\d{1,2}月)(?:日常)?\s*$/)
  return match?.[1] ?? null
}

export function tripsForCity(trips: readonly string[], city: string): string[] {
  return trips
    .filter((name) => tripCityLabel(name) === city)
    .sort(compareTripNamesByPeriodDesc)
}

export function tripPickLabel(tripName: string, siblings: readonly string[]): string {
  const period = tripPeriodLabel(tripName)
  if (!period) return tripName
  const samePeriod = siblings.filter((name) => tripPeriodLabel(name) === period)
  if (samePeriod.length > 1) return tripName
  return period
}
