import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent,
} from 'react'
import PullToRefresh from 'react-simple-pull-to-refresh'
import ExpenseList from '@/components/business/expense/ExpenseList'
import SettlementModal from '@/components/business/shared/SettlementModal'
import Summary from '@/components/business/Summary'
import {
  PullRefreshHint,
  PullRefreshRefreshing,
} from '@/components/layout/PullRefreshIndicator'
import {
  BatchDeleteConfirmModal,
  SelectModeDeleteBar,
  SelectModeHeader,
} from '@/components/ui/SelectModeChrome'
import BackButton from '@/components/ui/BackButton'
import { showToast } from '@/components/ui/Toast'
import { useListSelectMode } from '@/hooks/useListSelectMode'
import {
  loadExpenseSortPref,
  loadSettlementEnabled,
  saveExpenseSortPref,
  type ExpenseSortBy,
} from '@/lib/storage'
import { CATEGORIES, type Expense } from '@/types'
import { ExportNavIcon, SettleIcon } from '@/components/layout/icons'
import { sortExpensesBy } from '@/utils/tripOverview'

/**
 * 行程详情左右滑的分类顺序。空串表示「全部」，其余与 CATEGORIES 一致。
 */
const DETAIL_CATEGORY_VALUES = ['', ...CATEGORIES] as const

/**
 * 足迹里打开的单条行程：分类筛选、左右滑切分类、结算、导出、长按菜单和记一笔入口。
 */
export function TripDetail({
  tripName,
  expenses,
  ledgerExpenses = [],
  budget,
  onBack,
  onExport,
  onAdd,
  onEdit,
  onCopy,
  onDelete,
  onDeleteMany,
  onRefresh,
}: {
  tripName: string
  expenses: Expense[]
  /** 账本全部账单：日常月度小结找上月同名行程 */
  ledgerExpenses?: Expense[]
  /** 行程预算（正数，基准币）；null/未设则不显示进度条 */
  budget: number | null
  onBack: () => void
  onExport: () => void
  /** 打开记一笔；传入当前筛选分类时表单预选该分类（「全部」不传） */
  onAdd: (category?: string) => void
  onEdit: (id: string) => void
  /** 长按菜单「复制为新账单」→ 跳转记账页并回填 */
  onCopy?: (id: string) => void
  onDelete: (id: string) => void
  onDeleteMany: (ids: string[]) => Promise<void>
  /** 下拉刷新：重拉当前账本账单（含本行程） */
  onRefresh: () => Promise<void>
}) {
  const [detailCategory, setDetailCategory] = useState<string>('')
  const [sortBy, setSortBy] = useState<ExpenseSortBy>(loadExpenseSortPref)
  const [swipeResetKey, setSwipeResetKey] = useState(0)
  const [settlementOpen, setSettlementOpen] = useState(false)
  const [settlementEnabled, setSettlementEnabled] = useState(loadSettlementEnabled)
  const touchStartRef = useRef<{
    x: number
    y: number
    onCard: boolean
    cardOpen: boolean
  } | null>(null)

  /** 仅明细列表：先分类筛选，再按偏好倒序；汇总仍用原始 expenses */
  const filteredList = useMemo(() => {
    const filtered = expenses.filter(
      (expense) => !detailCategory || expense.category === detailCategory,
    )
    return sortExpensesBy(filtered, sortBy)
  }, [detailCategory, expenses, sortBy])

  function toggleSortBy() {
    const next: ExpenseSortBy = sortBy === 'expense' ? 'created' : 'expense'
    setSortBy(next)
    saveExpenseSortPref(next)
    setSwipeResetKey((key) => key + 1)
  }

  const itemIds = useMemo(
    () => filteredList.map((expense) => expense.id),
    [filteredList],
  )

  const select = useListSelectMode({
    itemIds,
    historyKey: 'expense-select',
    onEnterSideEffects: () => {
      setSettlementOpen(false)
      setSwipeResetKey((key) => key + 1)
    },
  })

  useEffect(() => {
    setSettlementEnabled(loadSettlementEnabled())
  }, [tripName])

  function switchCategory(next: string) {
    if (next === detailCategory) return
    setDetailCategory(next)
    setSwipeResetKey((key) => key + 1)
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (select.selectMode) return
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
    if (select.selectMode) return
    const start = touchStartRef.current
    touchStartRef.current = null
    if (!start) return

    const touch = event.changedTouches[0]
    if (!touch) return

    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y
    if (Math.abs(deltaX) <= Math.abs(deltaY) * 1.5) return
    if (Math.abs(deltaX) <= 60) return
    if (start.onCard && !start.cardOpen) return
    if (start.onCard && start.cardOpen && deltaX < 0) return

    const index = DETAIL_CATEGORY_VALUES.indexOf(
      detailCategory as (typeof DETAIL_CATEGORY_VALUES)[number],
    )
    const currentIndex = index >= 0 ? index : 0

    if (deltaX > 0) {
      if (currentIndex <= 0) return
      switchCategory(DETAIL_CATEGORY_VALUES[currentIndex - 1])
      return
    }

    if (currentIndex >= DETAIL_CATEGORY_VALUES.length - 1) return
    switchCategory(DETAIL_CATEGORY_VALUES[currentIndex + 1])
  }

  async function confirmBatchDelete() {
    if (select.batchDeleting || select.selectedCount === 0) return
    const ids = itemIds.filter((id) => select.selectedIds.has(id))
    if (ids.length === 0) return
    select.setBatchDeleting(true)
    try {
      await onDeleteMany(ids)
      select.setConfirmOpen(false)
      select.exitSelectMode()
      showToast(`已删除 ${ids.length} 笔账单`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '删除失败')
    } finally {
      select.setBatchDeleting(false)
    }
  }

  const pullDisabled =
    select.selectMode ||
    select.batchDeleting ||
    select.confirmOpen ||
    settlementOpen

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* 顶栏固定在 PTR 外，下拉只带动下方汇总与列表 */}
      <header
        className="z-40 shrink-0 space-y-2 bg-[#f5f5f4] pb-2"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.25rem)' }}
      >
        {select.selectMode ? (
          <SelectModeHeader
            selectedCount={select.selectedCount}
            allSelected={select.allSelected}
            onCancel={select.exitSelectMode}
            onToggleSelectAll={select.toggleSelectAll}
            withSafeArea={false}
            className="px-4 pt-2"
          />
        ) : (
          <>
            <div className="flex items-center justify-between px-4 py-2">
              <BackButton onClick={onBack} />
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
                  onClick={() => onAdd(detailCategory || undefined)}
                >
                  + 记一笔
                </button>
              </div>
            </div>
            <div className="space-y-2 px-6">
              <h2 className="text-xl font-extralight tracking-wide text-[#4a5568]">
                {tripName}
              </h2>
              <div className="flex w-full items-center justify-between">
                {['全部', ...CATEGORIES].map((category) => {
                  const value = category === '全部' ? '' : category
                  const selected = detailCategory === value
                  return (
                    <button
                      key={category}
                      type="button"
                      className={`relative flex min-h-9 flex-1 flex-col items-center justify-end pb-1.5 text-[13px] font-light tracking-tight transition-colors duration-[450ms] ease-in-out ${
                        selected
                          ? 'font-medium text-[#4a5568]'
                          : 'text-[#9ca3af]'
                      }`}
                      onClick={() => switchCategory(value)}
                    >
                      <span className="whitespace-nowrap">{category}</span>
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
          </>
        )}
      </header>

      <PullToRefresh
        onRefresh={onRefresh}
        isPullable={!pullDisabled}
        pullingContent={<PullRefreshHint />}
        refreshingContent={<PullRefreshRefreshing />}
        pullDownThreshold={68}
        maxPullDownDistance={96}
        resistance={1.4}
        backgroundColor="transparent"
        className="ledger-ptr min-h-0 flex-1"
      >
        <div
          key={detailCategory || 'all'}
          className={`detail-fade-in-up flex flex-col gap-4 px-6 pb-4 ${
            select.selectMode ? 'pb-28' : ''
          }`}
        >
          {!select.selectMode ? (
            <Summary
              tripName={tripName}
              expenses={expenses}
              ledgerExpenses={ledgerExpenses}
              budget={budget}
              selectedCategory={detailCategory}
              onSelectCategory={switchCategory}
              sortBy={sortBy}
              onToggleSort={toggleSortBy}
            />
          ) : null}
          <div className="flex flex-col">
            {detailCategory && filteredList.length === 0 ? (
              <p
                key={`empty-${detailCategory}`}
                className="soft-enter text-sm font-light text-[#9ca3af]"
              >
                该分类下暂无记录
              </p>
            ) : (
              <div
                key={`list-${detailCategory || 'all'}-${sortBy}`}
                className="soft-enter"
              >
                <ExpenseList
                  expenses={filteredList}
                  resetKey={swipeResetKey}
                  onEdit={onEdit}
                  onCopy={onCopy}
                  onDelete={onDelete}
                  selectMode={select.selectMode}
                  selectedIds={select.selectedIds}
                  onToggleSelect={select.toggleSelect}
                  onEnterSelect={select.enterSelectMode}
                />
                {filteredList.length > 0 ? (
                  <p className="mt-6 mb-12 text-center text-xs text-[#b0b8c4]">
                    没有更多记录了
                  </p>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </PullToRefresh>

      {select.selectMode ? (
        <SelectModeDeleteBar
          disabled={select.selectedCount === 0}
          deleting={select.batchDeleting}
          aboveBottomNav={false}
          onDelete={() => {
            if (select.selectedCount === 0) {
              showToast('请先选择账单')
              return
            }
            select.setConfirmOpen(true)
          }}
        />
      ) : null}

      <BatchDeleteConfirmModal
        open={select.confirmOpen}
        title="确认删除"
        deleting={select.batchDeleting}
        confirmDisabled={select.batchDeleting || select.selectedCount === 0}
        onClose={() => select.setConfirmOpen(false)}
        onConfirm={() => {
          void confirmBatchDelete()
        }}
      >
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          确认删除选中的 {select.selectedCount} 笔账单吗？数据无法恢复。
        </p>
      </BatchDeleteConfirmModal>

      <SettlementModal
        open={settlementOpen && !select.selectMode}
        tripName={tripName}
        expenses={expenses}
        onClose={() => setSettlementOpen(false)}
      />
    </div>
  )
}
