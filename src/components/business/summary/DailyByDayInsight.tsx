/**
 * @file 日常账本 ·「按日」组合洞察
 * @description 日：压缩热力 + 每日柱。周：藏起热力，按自然周对比柱。
 */
import { useMemo, useRef, useState } from 'react'
import DailyDayBars from '@/components/business/summary/DailyDayBars'
import DailyDayCompare from '@/components/business/summary/DailyDayCompare'
import DailyHeatmap from '@/components/business/summary/DailyHeatmap'
import { buildWeekCompareRows } from '@/components/business/summary/dailyDayCompareModel'
import {
  localTodayIso,
  type DailyHeatmapData,
  type MoneyMode,
} from '@/components/business/summary/dailyHeatmapModel'
import SegmentedControl from '@/components/ui/SegmentedControl'
import type { Expense } from '@/types'
import {
  formatAmountWithCurrency,
  type CurrencyDisplayMode,
} from '@/utils/currencyDisplay'
import type { DateRange } from '@/utils/dailyLedger'

const GRAIN_OPTIONS = [
  { value: 'day', label: '按日' },
  { value: 'week', label: '按周' },
] as const

export type DayInsightGrain = 'day' | 'week'

type Props = {
  expenses: Expense[]
  dateRange: DateRange
  selectedDay: string
  onSelectDay: (isoDay: string) => void
  currencyMode: CurrencyDisplayMode
  moneyMode?: MoneyMode
  heatData?: DailyHeatmapData | null
  /** 与顶部大盘同口径合计，校正柱图求和 */
  expectedTotal?: number | null
  /** 日 / 周；由统计页持有时，列表筛选与图表一致 */
  grain?: DayInsightGrain
  onGrainChange?: (grain: DayInsightGrain) => void
  /** 选中周的起始日；空 = 未筛周 */
  selectedWeekStart?: string
  /** start 空串表示清除周筛选 */
  onSelectWeek?: (start: string, end: string) => void
}

/** @description 按日默认；按周只换柱图，不另开顶栏 Tab */
export default function DailyByDayInsight({
  expenses,
  dateRange,
  selectedDay,
  onSelectDay,
  currencyMode,
  moneyMode = 'expense',
  heatData = null,
  expectedTotal = null,
  grain: grainProp,
  onGrainChange,
  selectedWeekStart,
  onSelectWeek,
}: Props) {
  const [localGrain, setLocalGrain] = useState<DayInsightGrain>('day')
  const [localWeek, setLocalWeek] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const grain = grainProp ?? localGrain
  const activeWeek =
    selectedWeekStart !== undefined ? selectedWeekStart : localWeek
  const moneyLabel = moneyMode === 'income' ? '收入' : '支出'

  const todayIso = localTodayIso()
  const weekChart = useMemo(
    () =>
      buildWeekCompareRows(
        expenses,
        dateRange,
        moneyMode,
        heatData,
        expectedTotal,
        todayIso,
      ),
    [expenses, dateRange, moneyMode, heatData, expectedTotal, todayIso],
  )
  const weekRows = weekChart.rows
  const yMax = Math.max(...weekRows.map((row) => row.barValue), 1)
  const selectedWeek = weekRows.find((row) => row.key === activeWeek)

  function changeGrain(next: DayInsightGrain) {
    if (grainProp === undefined) setLocalGrain(next)
    onGrainChange?.(next)
    if (next === 'day') pickWeek('', '')
  }

  function pickWeek(start: string, end: string) {
    if (onSelectWeek) {
      onSelectWeek(start, end)
      return
    }
    setLocalWeek((prev) => (start && prev === start ? '' : start))
  }

  return (
    <div className="space-y-2">
      <div
        className="flex justify-start"
        onClick={(event) => event.stopPropagation()}
      >
        <SegmentedControl
          compact
          ariaLabel="按日或按周"
          options={GRAIN_OPTIONS}
          value={grain}
          onChange={changeGrain}
        />
      </div>

      {grain === 'day' ? (
        <>
          <DailyHeatmap
            expenses={expenses}
            dateRange={dateRange}
            selectedDay={selectedDay}
            onSelectDay={onSelectDay}
            moneyMode={moneyMode}
            heatData={heatData}
            embedded
            compact
            hideCaption
          />
          <DailyDayCompare
            expenses={expenses}
            dateRange={dateRange}
            currencyMode={currencyMode}
            selectedDay={selectedDay}
            onSelectDay={onSelectDay}
            moneyMode={moneyMode}
            heatData={heatData}
            expectedTotal={expectedTotal}
            compact
          />
        </>
      ) : (
        <div
          className="daily-month-chart space-y-1.5"
          data-summary-interactive
          onClick={(event) => event.stopPropagation()}
        >
          <p className="text-[10px] font-light text-mute-warm-soft">
            每周{moneyLabel}对比
          </p>
          <DailyDayBars
            rows={weekRows}
            yMax={yMax}
            currency={weekChart.currency}
            currencyMode={currencyMode}
            activeKey={activeWeek}
            moneyLabel={moneyLabel}
            scrollRef={scrollRef}
            compact
            clustered
            onSelectIndex={(index) => {
              const row = weekRows[index]
              if (!row) return
              pickWeek(row.key, row.end)
            }}
          />
          {selectedWeek ? (
            <p className="text-center text-[10px] font-light tabular-nums text-ink-soft">
              {selectedWeek.spanLabel} · {moneyLabel}{' '}
              {formatAmountWithCurrency(
                selectedWeek.amount,
                selectedWeek.currency || weekChart.currency,
                currencyMode,
              )}
            </p>
          ) : null}
        </div>
      )}
    </div>
  )
}
