/**
 * @file 汇总卡顶栏：标题、笔数、视图切换
 */
import ViewModeIcon from '@/components/business/summary/ViewModeIcon'
import type { ViewMode } from '@/components/business/summary/summaryModel'

type SummaryHeaderProps = {
  selectedCategory: string
  totalCount: number
  isAll: boolean
  viewMode: ViewMode
  onCycleViewMode: () => void
}

export default function SummaryHeader({
  selectedCategory,
  totalCount,
  isAll,
  viewMode,
  onCycleViewMode,
}: SummaryHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-[10px] font-light tracking-wide text-[#c4c0ba]">
        {selectedCategory ? selectedCategory : '总支出'}
      </p>
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-[#f3f4f6] px-2 py-0.5 text-[10px] font-light text-[#9ca3af]">
          共 {totalCount} 笔
        </span>
        {isAll ? (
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
