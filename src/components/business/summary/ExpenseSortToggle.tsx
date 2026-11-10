/**
 * @file 账单列表排序切换
 * @description 放在汇总卡下方、明细列表上方，靠右，不抢图表切换视线。
 */
import { SortArrowIcon } from '@/components/layout/icons'
import type { ExpenseSortBy } from '@/lib/storage'

type Props = {
  sortBy: ExpenseSortBy
  onToggle: () => void
}

/** @description 消费时间 / 记录时间 轻量切换 */
export default function ExpenseSortToggle({ sortBy, onToggle }: Props) {
  return (
    <div className="flex justify-end px-0">
      <button
        type="button"
        aria-label={
          sortBy === 'expense'
            ? '当前按消费时间，点击改为按记录时间'
            : '当前按记录时间，点击改为按消费时间'
        }
        className="flex items-center gap-0.5 rounded-full px-1 py-0.5 text-[10px] font-light text-[#9ca3af] transition-opacity active:opacity-60"
        onClick={onToggle}
      >
        <SortArrowIcon flipped={sortBy === 'created'} />
        <span key={sortBy} className="soft-enter whitespace-nowrap">
          {sortBy === 'expense' ? '消费时间' : '记录时间'}
        </span>
      </button>
    </div>
  )
}
