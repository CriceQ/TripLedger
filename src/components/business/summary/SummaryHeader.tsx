/**
 * @file 汇总卡顶栏：标题、笔数、视图 / 图表切换
 * @description
 * 支出/全部：构成|按日|月度；收入：仅构成|月度。
 */
import type { DailyInsightView } from '@/components/business/summary/DailyInsightPanel'
import ViewModeIcon from '@/components/business/summary/ViewModeIcon'
import type { ViewMode } from '@/components/business/summary/summaryModel'
import SegmentedControl from '@/components/ui/SegmentedControl'

/** 全部 / 支出：三档（按日 = 热力 + 柱图） */
export const EXPENSE_INSIGHT_OPTIONS = [
  { value: 'pie', label: '构成' },
  { value: 'day', label: '按日' },
  { value: 'month', label: '月度' },
] as const

/** 收入：无按日 */
export const INCOME_INSIGHT_OPTIONS = [
  { value: 'pie', label: '构成' },
  { value: 'month', label: '月度' },
] as const

type InsightOption = { value: DailyInsightView; label: string }

type SummaryHeaderProps = {
  selectedCategory: string
  totalCount: number
  isAll: boolean
  viewMode: ViewMode
  onCycleViewMode: () => void
  /** 日常账本「全部」时标题改为结余 */
  titleOverride?: string
  /** 日常支出构成视图：隐藏 list/pie/line 切换 */
  hideViewToggle?: boolean
  /** 日常：环形 / 按日 / 月度单槽 */
  insightView?: DailyInsightView
  onInsightViewChange?: (view: DailyInsightView) => void
  /** 收入仅两档；默认三档 */
  insightOptions?: readonly InsightOption[]
}

export default function SummaryHeader({
  selectedCategory,
  totalCount,
  isAll,
  viewMode,
  onCycleViewMode,
  titleOverride,
  hideViewToggle = false,
  insightView,
  onInsightViewChange,
  insightOptions = EXPENSE_INSIGHT_OPTIONS,
}: SummaryHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p
        key={titleOverride || selectedCategory || 'total'}
        className="hero-fade min-w-0 truncate text-[10px] font-light tracking-wide text-mute-warm-soft"
      >
        {selectedCategory
          ? selectedCategory
          : titleOverride || '总支出'}
      </p>
      <div className="flex shrink-0 items-center gap-1.5">
        <span className="rounded-full bg-[#f3f4f6] px-2 py-0.5 text-[10px] font-light text-mute-soft">
          共 {totalCount} 笔
        </span>
        {insightView && onInsightViewChange ? (
          <SegmentedControl
            compact
            ariaLabel="切换图表"
            options={insightOptions}
            value={insightView}
            onChange={onInsightViewChange}
          />
        ) : null}
        {isAll && !hideViewToggle ? (
          <button
            type="button"
            aria-label={`切换视图，当前 ${viewMode}`}
            className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft transition-opacity active:opacity-50"
            onClick={onCycleViewMode}
          >
            <ViewModeIcon mode={viewMode} />
          </button>
        ) : null}
      </div>
    </div>
  )
}
