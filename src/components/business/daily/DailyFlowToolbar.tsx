/**
 * @file 日常流水 · 控制面板内筛选条
 * @description 二级收支胶囊（居中窄宽）+ 三级分类横滑 + 月份；与一级 Tab 共用 gap-2 控制中心。
 */
import { CATEGORIES, INCOME_CATEGORIES } from '@/types'
import type { DailyFlowTxFilter } from '@/hooks/useDailyFlowExpenses'
import { formatMonthKeyLabel, type MonthKey } from '@/utils/dailyFlow'

const TX_TABS: { value: DailyFlowTxFilter; label: string }[] = [
  { value: '', label: '全部' },
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
]

/** 按下瞬间微形变；transform/颜色统一 150ms 跟手（去 scale-95 钝感） */
const TAP = 'transition-all duration-150 ease-out active:scale-[0.98]'

type Props = {
  /** 当前屏幕可见月份（滚动联动） */
  monthKey: MonthKey
  txFilter: DailyFlowTxFilter
  /** 二级分类；空字符串表示「全部」 */
  category: string
  onOpenMonth: () => void
  onTxFilterChange: (next: DailyFlowTxFilter) => void
  onCategoryChange: (next: string) => void
}

/** @description 流水筛选：窄胶囊收支 + 条件分类 + 月份 */
export default function DailyFlowToolbar({
  monthKey,
  txFilter,
  category,
  onOpenMonth,
  onTxFilterChange,
  onCategoryChange,
}: Props) {
  const categoryTabs =
    txFilter === 'expense'
      ? (CATEGORIES as readonly string[])
      : txFilter === 'income'
        ? (INCOME_CATEGORIES as readonly string[])
        : null

  return (
    <div className="flex flex-col gap-2">
      {/* 二级：全部 | 支出 | 收入 · 窄胶囊居中，不占满全宽 */}
      <div className="flex justify-center">
        <div
          role="tablist"
          aria-label="收支筛选"
          className="inline-flex rounded-full bg-gray-100 p-1"
        >
          {TX_TABS.map((tab) => {
            const selected = txFilter === tab.value
            return (
              <button
                key={tab.value || 'all'}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`min-h-8 shrink-0 rounded-full px-4 text-xs font-light tracking-tight ${TAP} ${
                  selected
                    ? 'bg-white font-medium text-slate-600 shadow-paper-sm'
                    : 'text-gray-400'
                }`}
                onClick={() => {
                  if (txFilter === tab.value) return
                  onTxFilterChange(tab.value)
                }}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* 三级分类：仅支出/收入时展示，横向可滑 */}
      {categoryTabs ? (
        <div
          role="tablist"
          aria-label="分类筛选"
          className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <CategoryChip
            label="全部"
            selected={!category}
            onClick={() => onCategoryChange('')}
          />
          {categoryTabs.map((name) => (
            <CategoryChip
              key={name}
              label={name}
              selected={category === name}
              onClick={() => onCategoryChange(name)}
            />
          ))}
        </div>
      ) : null}

      {/* 月份选择 */}
      <div className="flex justify-center">
        <button
          type="button"
          className={`inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-light text-slate-500 ${TAP}`}
          onClick={onOpenMonth}
        >
          <span className="tabular-nums">{formatMonthKeyLabel(monthKey)}</span>
          <span aria-hidden className="text-[10px] text-slate-400">
            ˅
          </span>
        </button>
      </div>
    </div>
  )
}

type ChipProps = {
  label: string
  selected: boolean
  onClick: () => void
}

/** @description 三级分类胶囊：轻触缩放 + 选中色平顺过渡 */
function CategoryChip({ label, selected, onClick }: ChipProps) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-light tracking-tight ${TAP} ${
        selected
          ? 'bg-slate-600 font-medium text-white'
          : 'bg-stone-100 text-stone-400 active:bg-stone-200'
      }`}
      onClick={onClick}
    >
      {label}
    </button>
  )
}

/** @description 三个浅灰跳动小点 */
export function DailyFlowLoadingDots() {
  return (
    <div className="flex items-center gap-1.5" aria-label="加载中">
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-300 [animation-delay:0ms]" />
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-300 [animation-delay:150ms]" />
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-300 [animation-delay:300ms]" />
    </div>
  )
}
