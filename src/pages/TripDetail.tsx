import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type TouchEvent,
} from 'react'
import ExpenseList from '@/components/business/expense/ExpenseList'
import SettlementModal from '@/components/business/SettlementModal'
import Summary from '@/components/business/Summary'
import { loadSettlementEnabled } from '@/storage'
import { CATEGORIES, type Expense } from '@/types'
import {
  BackChevronIcon,
  ExportNavIcon,
  SettleIcon,
} from '@/components/layout/icons'

/**
 * 行程详情左右滑的分类顺序。空串表示「全部」，其余与 CATEGORIES 一致。
 */
const DETAIL_CATEGORY_VALUES = ['', ...CATEGORIES] as const

/**
 * 足迹里打开的单条行程：分类筛选、左右滑切分类、结算、导出和记一笔入口。
 */
export function TripDetail({
  tripName,
  expenses,
  onBack,
  onExport,
  onAdd,
  onEdit,
  onDelete,
}: {
  tripName: string
  expenses: Expense[]
  onBack: () => void
  onExport: () => void
  onAdd: () => void
  onEdit: (id: string) => void
  onDelete: (id: string) => void
}) {
  const [detailCategory, setDetailCategory] = useState<string>('')
  const [swipeResetKey, setSwipeResetKey] = useState(0)
  const [settlementOpen, setSettlementOpen] = useState(false)
  const [settlementEnabled, setSettlementEnabled] = useState(loadSettlementEnabled)
  const categoryTabsRef = useRef<HTMLDivElement>(null)
  const [categoryBar, setCategoryBar] = useState({ left: 0, width: 0 })
  const touchStartRef = useRef<{
    x: number
    y: number
    onCard: boolean
    cardOpen: boolean
  } | null>(null)

  // 依赖 [tripName]：换一条行程时重读本地开关。设置页改完再进详情才能生效，不能只在首次挂载读一次。
  useEffect(() => {
    setSettlementEnabled(loadSettlementEnabled())
  }, [tripName])

  // 依赖 [detailCategory, tripName]：换分类或换行程后，用选中按钮的位置重画下划线。
  // 用 layout effect，是为了在浏览器绘制前量好 offset，避免下划线从 0 跳到目标位置。
  useLayoutEffect(() => {
    const root = categoryTabsRef.current
    // ref 还没挂上就不要量；对 null 读 offset 会抛错，下划线保持初始的 0。
    if (!root) return
    const selected = root.querySelector(
      '[data-category-selected="true"]',
    ) as HTMLElement | null
    // 没有选中项时不把下划线写成 0 宽，保留上一次的位置，等下一次测量。
    if (!selected) return
    setCategoryBar({
      left: selected.offsetLeft,
      width: selected.offsetWidth,
    })
  }, [detailCategory, tripName])

  const filteredList = expenses.filter(
    (expense) => !detailCategory || expense.category === detailCategory,
  )

  function switchCategory(next: string) {
    if (next === detailCategory) return
    setDetailCategory(next)
    // 递增 key 让账单列表重挂载，收起已经滑开的卡片，避免切分类后删除按钮还露着。
    setSwipeResetKey((key) => key + 1)
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    // 少数 WebView 的 changedTouches 是空的，退回 touches。
    // 两个都没有就忽略这次触摸，避免读 clientX 抛错。
    const touch = event.changedTouches[0] ?? event.touches[0]
    if (!touch) return
    const target = event.target as Element | null
    const card = target?.closest?.('[data-expense-card]') as HTMLElement | null
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      onCard: Boolean(card),
      cardOpen: card?.dataset.open === 'true',
    }
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current
    touchStartRef.current = null
    // 没有成对的 touchstart（例如触摸开始于组件外）时无法计算位移。
    if (!start) return

    // 结束事件没有触点时不算滑动。
    const touch = event.changedTouches[0]
    if (!touch) return

    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y
    // 1.5：横向位移必须明显大于纵向，否则当成上下滚动，不切分类。
    if (Math.abs(deltaX) <= Math.abs(deltaY) * 1.5) return
    // 60px：短滑动忽略，防止轻触或微抖切走分类。
    if (Math.abs(deltaX) <= 60) return

    // 卡片未展开时，左右滑留给卡片自己做露出/删除，这里不切分类。
    if (start.onCard && !start.cardOpen) return
    // 卡片已展开时，左滑仍留给卡片收起；只有右滑才切到上一个分类。
    if (start.onCard && start.cardOpen && deltaX < 0) return

    const index = DETAIL_CATEGORY_VALUES.indexOf(
      detailCategory as (typeof DETAIL_CATEGORY_VALUES)[number],
    )
    // indexOf 找不到时是 -1。落回 0（全部），避免从 -1 去加减把分类切飞。
    const currentIndex = index >= 0 ? index : 0

    if (deltaX > 0) {
      if (currentIndex <= 0) return
      switchCategory(DETAIL_CATEGORY_VALUES[currentIndex - 1])
      return
    }

    if (currentIndex >= DETAIL_CATEGORY_VALUES.length - 1) return
    switchCategory(DETAIL_CATEGORY_VALUES[currentIndex + 1])
  }

  return (
    <div
      className="flex min-h-full flex-1 flex-col gap-5 px-6 pb-2"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <header
        // 1.75rem：safe-area 变量缺失时的刘海兜底；0.25rem：顶栏再往下让一点，避免贴住状态栏
        className="sticky top-0 z-40 -mx-6 space-y-2 bg-[#f5f5f4] pb-2"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.25rem)' }}
      >
        <div className="flex items-center justify-between px-4 py-2">
          <button
            type="button"
            aria-label="返回"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/50 text-[#4a5568] transition-colors active:bg-white"
            onClick={onBack}
          >
            <BackChevronIcon />
          </button>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1">
              {settlementEnabled ? (
                <button
                  type="button"
                  className="flex h-11 min-w-11 flex-col items-center justify-center gap-0.5 px-1.5 text-[#7a8a9e] transition-opacity active:opacity-70"
                  onClick={() => setSettlementOpen(true)}
                >
                  <SettleIcon />
                  <span className="text-[10px] font-light leading-none">结算</span>
                </button>
              ) : null}
              <button
                type="button"
                className="flex h-11 min-w-11 flex-col items-center justify-center gap-0.5 px-1.5 text-[#7a8a9e] transition-opacity active:opacity-70"
                onClick={onExport}
              >
                <ExportNavIcon />
                <span className="text-[10px] font-light leading-none">导出</span>
              </button>
            </div>
            <button
              type="button"
              className="rounded-full bg-[#4a5568] px-3.5 py-1.5 text-sm font-light text-white transition-opacity active:opacity-80"
              onClick={onAdd}
            >
              + 记一笔
            </button>
          </div>
        </div>
        <div className="space-y-2 px-6">
          <h2 className="text-xl font-extralight tracking-wide text-[#4a5568]">{tripName}</h2>
          <div
            ref={categoryTabsRef}
            className="scrollbar-hide relative flex gap-4 overflow-x-auto pb-1.5"
          >
            {['全部', ...CATEGORIES].map((category) => {
              const value = category === '全部' ? '' : category
              const selected = detailCategory === value
              return (
                <button
                  key={category}
                  type="button"
                  data-category-selected={selected ? 'true' : 'false'}
                  className={`relative z-[1] min-h-9 shrink-0 pb-1.5 text-sm font-light whitespace-nowrap transition-colors duration-[450ms] ease-in-out ${
                    selected ? 'text-[#4a5568]' : 'text-[#787774]'
                  }`}
                  onClick={() => switchCategory(value)}
                >
                  {category}
                </button>
              )
            })}
            {/* 450ms：下划线和分类文字共用的过渡时长，两条动画才同步。 */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 h-px bg-[#4a5568] transition-all duration-[450ms] ease-in-out"
              style={{
                left: categoryBar.left,
                width: categoryBar.width,
              }}
            />
          </div>
        </div>
      </header>
      {/* 空分类是「全部」，不能当 React key，所以用 all。300px 撑住摘要区，切分类时页面高度不塌。 */}
      <div
        key={detailCategory || 'all'}
        className="detail-fade-in-up flex min-h-[300px] flex-col gap-5"
      >
        <Summary
          tripName={tripName}
          expenses={expenses}
          selectedCategory={detailCategory}
          onSelectCategory={switchCategory}
        />
        {/* 180px：空列表也留出稳定高度，避免「暂无记录」把下方留白顶上来跳动。 */}
        <div className="flex min-h-[180px] flex-col">
          {detailCategory && filteredList.length === 0 ? (
            <p className="text-sm font-light text-[#9ca3af]">该分类下暂无记录</p>
          ) : (
            <>
              <ExpenseList
                expenses={filteredList}
                resetKey={swipeResetKey}
                onEdit={onEdit}
                onDelete={onDelete}
              />
              {filteredList.length > 0 ? (
                <p className="mt-6 mb-12 text-center text-xs text-[#b0b8c4]">
                  没有更多记录了
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>

      <SettlementModal
        open={settlementOpen}
        tripName={tripName}
        expenses={expenses}
        onClose={() => setSettlementOpen(false)}
      />
    </div>
  )
}
