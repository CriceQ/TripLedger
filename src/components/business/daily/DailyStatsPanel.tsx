// size-exempt: 日常统计筛选与洞察视图编排一体，强相关不宜再拆
/**
 * @file 日常账本 · 统计 Tab
 * @description 强时间筛选 + 服务端聚合图表；短区间才附带明细排行。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import DailyDateRangeSheet from '@/components/business/daily/DailyDateRangeSheet'
import DailyExpenseRank from '@/components/business/daily/DailyExpenseRank'
import { localTodayIso } from '@/components/business/summary/dailyHeatmapModel'
import { monthChartHighlightKey } from '@/components/business/summary/dailyMonthCompareModel'
import type { DailyInsightView } from '@/components/business/summary/DailyInsightPanel'
import Summary from '@/components/business/summary/Summary'
import type { DailySummaryPayload } from '@/api/stats/dailySummary'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import { useDailyMonthTrend } from '@/hooks/useDailyMonthTrend'
import type { Expense } from '@/types'
import {
  DAILY_LEDGER_TRIP_NAME,
  allowsDayCharts,
  defaultInsightDay,
  defaultInsightWeek,
  formatDateRangeLabel,
  isDateInRange,
  rangeForYearMonth,
  type DateRange,
} from '@/utils/dailyLedger'
import { buildDailyServerChartBundle } from '@/utils/dailyStatsSummary'
import { ensureGlobalExchangeRates } from '@/utils/fetchExchangeRate'

type Props = {
  spaceId: string | null
  expenses: Expense[]
  summary: DailySummaryPayload | null
  dateRange: DateRange
  onDateRangeChange: (next: DateRange) => void
  onEdit: (id: string) => void
  /** 区间账单加载中 */
  loading?: boolean
}

const TX_TABS = [
  { value: '' as const, label: '全部' },
  { value: 'expense' as const, label: '支出' },
  { value: 'income' as const, label: '收入' },
]

/** @description 统计：服务端 summary 喂图表；≤31 天明细喂排行 */
export default function DailyStatsPanel({
  spaceId,
  expenses,
  summary,
  dateRange,
  onDateRangeChange,
  onEdit,
  loading = false,
}: Props) {
  const [rangeOpen, setRangeOpen] = useState(false)
  const [txFilter, setTxFilter] = useState<'' | 'expense' | 'income'>('')
  const [subCategory, setSubCategory] = useState('')
  const [selectedDay, setSelectedDay] = useState(() =>
    defaultInsightDay(dateRange, localTodayIso()),
  )
  const [dayGrain, setDayGrain] = useState<'day' | 'week'>('day')
  const [weekRange, setWeekRange] = useState<{
    start: string
    end: string
  } | null>(null)
  /** ≤31 天默认落「按日」；长区间由 Summary 兜底到月度 */
  const [insightView, setInsightView] = useState<DailyInsightView>('day')
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()

  const dayChartsOk = allowsDayCharts(dateRange)
  const monthChartOn =
    insightView === 'month' ||
    ((txFilter === 'income' || !dayChartsOk) && insightView === 'day')
  const monthTrend = useDailyMonthTrend({
    spaceId,
    filterRange: dateRange,
    enabled: monthChartOn,
    baseCurrency,
    rates,
  })
  const monthHighlightKey = useMemo(
    () => monthChartHighlightKey(dateRange),
    [dateRange.start, dateRange.end],
  )
  const [chartMonthKey, setChartMonthKey] = useState('')
  const onChartMonth = useCallback((key: string) => {
    setChartMonthKey((prev) => (prev === key ? prev : key))
  }, [])
  useEffect(() => {
    if (!monthChartOn || !monthHighlightKey) return
    setChartMonthKey(monthHighlightKey)
  }, [monthChartOn, monthHighlightKey])
  const rankRange = useMemo(() => {
    if (!monthChartOn || !/^\d{4}-\d{2}$/.test(chartMonthKey)) return dateRange
    const year = Number(chartMonthKey.slice(0, 4))
    const month = Number(chartMonthKey.slice(5, 7))
    if (!year || !month) return dateRange
    return rangeForYearMonth(year, month)
  }, [monthChartOn, chartMonthKey, dateRange])

  useEffect(() => {
    void ensureGlobalExchangeRates(false)
  }, [])

  const serverBundle = useMemo(() => {
    if (!summary) return null
    return buildDailyServerChartBundle(
      summary,
      dateRange,
      baseCurrency,
      rates,
    )
  }, [summary, dateRange, baseCurrency, rates])

  const rangedExpenses = useMemo(
    () => expenses.filter((row) => isDateInRange(row.date, dateRange)),
    [expenses, dateRange],
  )

  useEffect(() => {
    if (!selectedDay) return
    if (!isDateInRange(selectedDay, dateRange)) setSelectedDay('')
  }, [dateRange, selectedDay])

  useEffect(() => {
    if (txFilter !== 'income') return
    if (insightView === 'day') setInsightView('pie')
  }, [txFilter, insightView])

  // 停在按日：今天在区间内选今天。不监听 selectedDay，避免再点取消后又被种回去
  useEffect(() => {
    if (insightView !== 'day' || dayGrain !== 'day') return
    setSelectedDay(defaultInsightDay(dateRange, localTodayIso()))
  }, [insightView, dayGrain, dateRange.start, dateRange.end])

  // 切到按周或改区间：今天在区间内选本周，否则不预选。不监听 weekRange，避免再点取消后又被种回去
  useEffect(() => {
    if (dayGrain !== 'week') return
    setWeekRange(defaultInsightWeek(dateRange, localTodayIso()))
  }, [dayGrain, dateRange.start, dateRange.end])

  // 离开按日（构成 / 月度 / 收入）时清掉选中日和周，大盘回到区间
  useEffect(() => {
    if (insightView === 'day') return
    setSelectedDay('')
    setWeekRange(null)
    setDayGrain('day')
  }, [insightView])

  const dateRangeLabel = useMemo(
    () => formatDateRangeLabel(dateRange),
    [dateRange],
  )

  const rankedSource = useMemo(() => {
    if (!dayChartsOk) return []
    return rangedExpenses.filter((row) => {
      if (txFilter === 'expense' && row.transactionType === 'income') {
        return false
      }
      if (txFilter === 'income' && row.transactionType !== 'income') {
        return false
      }
      if (subCategory && row.category !== subCategory) return false
      const day = row.date.slice(0, 10)
      if (weekRange) {
        return day >= weekRange.start && day <= weekRange.end
      }
      if (dayGrain === 'day' && selectedDay && day !== selectedDay) return false
      return true
    })
  }, [
    rangedExpenses,
    txFilter,
    subCategory,
    selectedDay,
    dayChartsOk,
    weekRange,
    dayGrain,
  ])

  const rankExpenses = useMemo(() => {
    if (!dayChartsOk) return []
    if (!monthChartOn || !chartMonthKey) return rankedSource
    return rankedSource.filter((row) => row.date.slice(0, 7) === chartMonthKey)
  }, [dayChartsOk, monthChartOn, chartMonthKey, rankedSource])

  /** 非默认日、选中周或细分类时才露出清除。当天是按日默认柱，不算筛选 */
  const showClear =
    Boolean(subCategory) ||
    Boolean(weekRange) ||
    (Boolean(selectedDay) && selectedDay !== localTodayIso())

  function switchTx(next: '' | 'expense' | 'income') {
    if (next === txFilter) return
    setTxFilter(next)
    setSubCategory('')
    if (next === 'income' && insightView === 'day') {
      setInsightView('pie')
    } else if (dayChartsOk) {
      setInsightView('day')
    }
  }

  function switchSub(next: string) {
    setSubCategory((prev) => (prev === next ? '' : next))
  }

  function selectHeatDay(isoDay: string) {
    setWeekRange(null)
    setSelectedDay((prev) => (prev === isoDay ? '' : isoDay))
  }

  function selectWeek(start: string, end: string) {
    if (!start) {
      setWeekRange(null)
      return
    }
    setSelectedDay('')
    setWeekRange((prev) => (prev?.start === start ? null : { start, end }))
  }

  function changeDayGrain(next: 'day' | 'week') {
    setDayGrain(next)
    if (next !== 'week') {
      setWeekRange(null)
      setSelectedDay(defaultInsightDay(dateRange, localTodayIso()))
      return
    }
    setSelectedDay('')
    setWeekRange(defaultInsightWeek(dateRange, localTodayIso()))
  }

  /** 清除：回按日并高亮今天（若今天在区间内） */
  function clearFilters() {
    setSubCategory('')
    setWeekRange(null)
    setDayGrain('day')
    setSelectedDay(defaultInsightDay(dateRange, localTodayIso()))
    setInsightView(dayChartsOk ? 'day' : 'month')
  }

  // 底部加大留白，避免排行最后一项被全局导航挡住
  return (
    <div className="flex flex-col pb-28">
      <div className="space-y-2 px-6 pb-2">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            className="relative shrink-0 overflow-hidden rounded-full border border-line bg-white px-3 py-1.5 text-xs font-light text-ink-soft transition-opacity active:opacity-80"
            onClick={() => setRangeOpen(true)}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={dateRangeLabel}
                className="block tabular-nums"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
                {dateRangeLabel}
              </motion.span>
            </AnimatePresence>
          </button>
          {showClear ? (
            <button
              type="button"
              className="text-xs font-light text-mute transition-opacity active:opacity-70"
              onClick={clearFilters}
            >
              清除筛选
            </button>
          ) : null}
        </div>

        <div className="flex w-full items-center justify-between">
          {TX_TABS.map((tab) => {
            const selected = txFilter === tab.value
            return (
              <button
                key={tab.value || 'all'}
                type="button"
                className={`relative flex min-h-9 flex-1 flex-col items-center justify-end pb-1.5 text-[13px] font-light tracking-tight transition-colors duration-[450ms] ease-in-out ${
                  selected
                    ? 'font-medium text-ink'
                    : 'text-mute-soft'
                }`}
                onClick={() => switchTx(tab.value)}
              >
                <span className="whitespace-nowrap">{tab.label}</span>
                <span
                  aria-hidden="true"
                  className={`mt-1 h-0.5 w-4 rounded-full transition-opacity duration-[450ms] ease-in-out ${
                    selected ? 'bg-ink opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-col gap-4 px-6">
        {loading ? (
          <p className="py-10 text-center text-sm font-light text-gray-400">
            统计加载中…
          </p>
        ) : (
          <>
            <Summary
              tripName={DAILY_LEDGER_TRIP_NAME}
              expenses={rangedExpenses}
              ledgerExpenses={rangedExpenses}
              budget={null}
              selectedCategory={subCategory}
              transactionFilter={txFilter}
              onSelectCategory={switchSub}
              selectedDay={selectedDay}
              onSelectDay={selectHeatDay}
              dayGrain={dayGrain}
              onDayGrainChange={changeDayGrain}
              selectedWeekStart={weekRange?.start ?? ''}
              selectedWeekEnd={weekRange?.end ?? ''}
              onSelectWeek={selectWeek}
              insightView={insightView}
              onInsightViewChange={setInsightView}
              dateRange={dateRange}
              serverBundle={serverBundle}
              trendMonthRows={monthChartOn ? monthTrend.rows : undefined}
              monthHighlightKey={monthHighlightKey}
              onSelectMonth={onChartMonth}
            />
            {/* 支出排行：短区间用本地明细 Top5；长区间走服务端金额分页 */}
            {txFilter !== 'income' ? (
              <DailyExpenseRank
                spaceId={spaceId}
                dateRange={rankRange}
                expenses={rankExpenses}
                category={subCategory}
                onEdit={onEdit}
              />
            ) : null}
          </>
        )}
      </div>

      <DailyDateRangeSheet
        open={rangeOpen}
        value={dateRange}
        onClose={() => setRangeOpen(false)}
        onChange={onDateRangeChange}
      />
    </div>
  )
}
