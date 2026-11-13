/**
 * @file 日常统计 · 月度对比的独立聚合
 * @description 只请求 `/api/stats/daily-summary` 的月桶，不拉明细。
 * 单月筛选展开为含该月的近 6 个月；整年则用当年 1–12 月。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  fetchDailySummary,
  type DailySummaryPayload,
} from '@/api/stats/dailySummary'
import {
  monthChartRange,
  type MonthCompareRow,
} from '@/components/business/summary/dailyMonthCompareModel'
import type { DateRange } from '@/utils/dailyLedger'
import { buildDailyServerChartBundle } from '@/utils/dailyStatsSummary'

type Args = {
  spaceId: string | null
  /** 左上角筛选，不是图表自己的查询区间 */
  filterRange: DateRange
  enabled: boolean
  baseCurrency: string
  rates: Record<string, number>
}

/** @description 月度 Tab 用更宽的聚合区间画对比柱 */
export function useDailyMonthTrend({
  spaceId,
  filterRange,
  enabled,
  baseCurrency,
  rates,
}: Args): { rows: MonthCompareRow[] | null; loading: boolean } {
  const chartRange = useMemo(
    () => monthChartRange(filterRange),
    [filterRange.start, filterRange.end],
  )
  const [payload, setPayload] = useState<DailySummaryPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const seqRef = useRef(0)

  useEffect(() => {
    const id = String(spaceId ?? '').trim()
    if (!enabled || !id || !chartRange.start || !chartRange.end) return
    const seq = ++seqRef.current
    let cancelled = false
    setLoading(true)
    void fetchDailySummary({
      spaceId: id,
      startDate: chartRange.start,
      endDate: chartRange.end,
    })
      .then((next) => {
        if (cancelled || seq !== seqRef.current) return
        setPayload(next)
      })
      .catch(() => {
        if (cancelled || seq !== seqRef.current) return
        setPayload(null)
      })
      .finally(() => {
        if (cancelled || seq !== seqRef.current) return
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [enabled, spaceId, chartRange.start, chartRange.end])

  const rows = useMemo(() => {
    if (!payload) return null
    if (
      payload.startDate !== chartRange.start ||
      payload.endDate !== chartRange.end
    ) {
      return null
    }
    return buildDailyServerChartBundle(
      payload,
      chartRange,
      baseCurrency,
      rates,
    ).monthRows
  }, [payload, chartRange, baseCurrency, rates])

  return { rows, loading }
}
