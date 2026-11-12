/**
 * @file 日常账本 ·「按日」组合洞察
 * @description 压缩热力日历 + 精简每日柱，同槽双层、共用选中日。
 */
import DailyDayCompare from '@/components/business/summary/DailyDayCompare'
import DailyHeatmap from '@/components/business/summary/DailyHeatmap'
import type {
  DailyHeatmapData,
  MoneyMode,
} from '@/components/business/summary/dailyHeatmapModel'
import type { Expense } from '@/types'
import type { CurrencyDisplayMode } from '@/utils/currencyDisplay'
import type { DateRange } from '@/utils/dailyLedger'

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
}

/** @description 按日：上热力下柱图，高度受控不叠成双页 */
export default function DailyByDayInsight({
  expenses,
  dateRange,
  selectedDay,
  onSelectDay,
  currencyMode,
  moneyMode = 'expense',
  heatData = null,
  expectedTotal = null,
}: Props) {
  return (
    <div className="space-y-2">
      {/* 摘要交给柱图脚注，热力只留网格与月份导航 */}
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
    </div>
  )
}
