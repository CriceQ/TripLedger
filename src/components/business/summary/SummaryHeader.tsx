/**
 * @file 汇总卡顶栏：标题、笔数、视图 / 图表切换
 * @description 日常构成视图用分段切换「构成|日历」；排序已移出本卡。
 */
import type { DailyInsightView } from '@/components/business/summary/DailyInsightPanel'
import ViewModeIcon from '@/components/business/summary/ViewModeIcon'
import type { ViewMode } from '@/components/business/summary/summaryModel'
import SegmentedControl from '@/components/ui/SegmentedControl'

const INSIGHT_OPTIONS = [
  { value: 'pie', label: '构成' },
  { value: 'heat', label: '日历' },
] as const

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
  /** 日常：环形 / 日历单槽 */
  insightView?: DailyInsightView
  onInsightViewChange?: (view: DailyInsightView) => void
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
}: SummaryHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="min-w-0 truncate text-[10px] font-light tracking-wide text-[#c4c0ba]">
        {selectedCategory
          ? selectedCategory
          : titleOverride || '总支出'}
      </p>
      <div className="flex shrink-0 items-center gap-1.5">
        <span className="rounded-full bg-[#f3f4f6] px-2 py-0.5 text-[10px] font-light text-[#9ca3af]">
          共 {totalCount} 笔
        </span>
        {/* 日常：清晰分段「构成 | 日历」 */}
        {insightView && onInsightViewChange ? (
          <SegmentedControl
            compact
            ariaLabel="切换图表"
            options={INSIGHT_OPTIONS}
            value={insightView}
            onChange={onInsightViewChange}
          />
        ) : null}
        {isAll && !hideViewToggle ? (
          <button
            type="button"
            aria-label={`切换视图，当前 ${viewMode}`}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#7a8a9e] transition-opacity active:opacity-50"
            onClick={onCycleViewMode}
          >
            <ViewModeIcon mode={viewMode} />
          </button>
        ) : null}
      </div>
    </div>
  )
}
