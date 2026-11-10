/**
 * @file 日常账本 · 统计 Tab
 * @description 强时间筛选 + 服务端聚合图表；短区间才附带明细排行。
 */
import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import DailyDateRangeSheet from '@/components/business/daily/DailyDateRangeSheet'
import DailyExpenseRank from '@/components/business/daily/DailyExpenseRank'
import type { DailyInsightView } from '@/components/business/summary/DailyInsightPanel'
import Summary from '@/components/business/summary/Summary'
import type { DailySummaryPayload } from '@/api/stats/dailySummary'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import type { Expense } from '@/types'
import {
  DAILY_LEDGER_TRIP_NAME,
  allowsDayCharts,
  formatDateRangeLabel,
  isDateInRange,
  type DateRange,
} from '@/utils/dailyLedger'
import { buildDailyServerChartBundle } from '@/utils/dailyStatsSummary'
import { ensureGlobalExchangeRates } from '@/utils/fetchExchangeRate'

type Props = {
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
  const [selectedDay, setSelectedDay] = useState('')
  const [insightView, setInsightView] = useState<DailyInsightView>('pie')
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()

  const dayChartsOk = allowsDayCharts(dateRange)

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
    if (insightView === 'heat' || insightView === 'day') {
      setInsightView('pie')
    }
  }, [txFilter, insightView])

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
      if (selectedDay && row.date.slice(0, 10) !== selectedDay) return false
      return true
    })
  }, [rangedExpenses, txFilter, subCategory, selectedDay, dayChartsOk])

  function switchTx(next: '' | 'expense' | 'income') {
    if (next === txFilter) return
    setTxFilter(next)
    setSubCategory('')
    if (next === 'income' && (insightView === 'heat' || insightView === 'day')) {
      setInsightView('pie')
    } else if (selectedDay) {
      setInsightView('heat')
    }
  }

  function switchSub(next: string) {
    setSubCategory((prev) => (prev === next ? '' : next))
  }

  function selectHeatDay(isoDay: string) {
    setSelectedDay((prev) => (prev === isoDay ? '' : isoDay))
  }

  return (
    <div className="flex flex-col pb-10">
      <div className="space-y-2 px-6 pb-2">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            className="relative shrink-0 overflow-hidden rounded-full border border-[#e2e8f0] bg-white px-3 py-1.5 text-xs font-light text-[#64748b] transition-opacity active:opacity-80"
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
          {subCategory || selectedDay ? (
            <button
              type="button"
              className="text-xs font-light text-[#94a3b8] transition-opacity active:opacity-70"
              onClick={() => {
                setSubCategory('')
                setSelectedDay('')
                setInsightView('pie')
              }}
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
                    ? 'font-medium text-[#4a5568]'
                    : 'text-[#9ca3af]'
                }`}
                onClick={() => switchTx(tab.value)}
              >
                <span className="whitespace-nowrap">{tab.label}</span>
                <span
                  aria-hidden="true"
                  className={`mt-1 h-0.5 w-4 rounded-full transition-opacity duration-[450ms] ease-in-out ${
                    selected ? 'bg-[#4a5568] opacity-100' : 'opacity-0'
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
              insightView={insightView}
              onInsightViewChange={setInsightView}
              dateRange={dateRange}
              serverBundle={serverBundle}
            />
            {/* 长区间不拉明细：排行仅短区间展示 */}
            {txFilter !== 'income' && dayChartsOk ? (
              <DailyExpenseRank expenses={rankedSource} onEdit={onEdit} />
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
