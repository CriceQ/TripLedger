/**
 * @file 汇总卡顶栏：标题、笔数、排序、视图切换
 */
import { SortArrowIcon } from '@/components/layout/icons'
import ViewModeIcon from '@/components/business/summary/ViewModeIcon'
import type { ViewMode } from '@/components/business/summary/summaryModel'
import type { ExpenseSortBy } from '@/lib/storage'

type SummaryHeaderProps = {
  selectedCategory: string
  totalCount: number
  isAll: boolean
  viewMode: ViewMode
  onCycleViewMode: () => void
  sortBy: ExpenseSortBy
  onToggleSort: () => void
  /** 日常账本「全部」时标题改为结余 */
  titleOverride?: string
  /** 日常支出构成视图：隐藏 list/pie/line 切换 */
  hideViewToggle?: boolean
}

export default function SummaryHeader({
  selectedCategory,
  totalCount,
  isAll,
  viewMode,
  onCycleViewMode,
  sortBy,
  onToggleSort,
  titleOverride,
  hideViewToggle = false,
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
        <button
          type="button"
          aria-label={
            sortBy === 'expense'
              ? '当前按消费时间，点击改为按记录时间'
              : '当前按记录时间，点击改为按消费时间'
          }
          className="flex items-center gap-0.5 rounded-full px-1 py-0.5 text-[10px] font-light text-[#9ca3af] transition-opacity active:opacity-60"
          onClick={onToggleSort}
        >
          <SortArrowIcon flipped={sortBy === 'created'} />
          <span key={sortBy} className="soft-enter whitespace-nowrap">
            {sortBy === 'expense' ? '消费时间' : '记录时间'}
          </span>
        </button>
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
