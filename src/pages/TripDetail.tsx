// size-exempt: 日常/旅行详情共用筛选·汇总·列表状态机，强相关不可拆
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import PullToRefresh from 'react-simple-pull-to-refresh'
import ExpenseList from '@/components/business/expense/ExpenseList'
import SettlementModal from '@/components/business/shared/SettlementModal'
import type { DailyInsightView } from '@/components/business/summary/DailyInsightPanel'
import ExpenseSortToggle from '@/components/business/summary/ExpenseSortToggle'
import Summary from '@/components/business/Summary'
import { normalizeTripName } from '@/components/business/trip/createTripModalHelpers'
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
import BusyOverlay from '@/components/ui/BusyOverlay'
import EmptyState from '@/components/ui/EmptyState'
import { showToast } from '@/components/ui/Toast'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { useListSelectMode } from '@/hooks/useListSelectMode'
import {
  loadExpenseSortPref,
  loadSettlementEnabled,
  saveExpenseSortPref,
  type ExpenseSortBy,
} from '@/lib/storage'
import {
  CATEGORIES,
  INCOME_CATEGORIES,
  type Expense,
  type TransactionType,
} from '@/types'
import { ExportNavIcon, SettleIcon } from '@/components/layout/icons'
import { useCurrentSpace } from '@/hooks/useCurrentSpace'
import { localTodayIso } from '@/components/business/summary/dailyHeatmapModel'
import { isDateInRange, type DateRange } from '@/utils/dailyLedger'
import { sortExpensesBy } from '@/utils/tripOverview'

/** 日常一级：全部 / 支出 / 收入 */
const DAILY_TX_TABS = [
  { value: '' as const, label: '全部' },
  { value: 'expense' as const, label: '支出' },
  { value: 'income' as const, label: '收入' },
]

/** 支出细分类（含「全部」） */
const EXPENSE_SUB_TABS = [
  { value: '', label: '全部' },
  ...CATEGORIES.map((name) => ({ value: name, label: name })),
]

/** 收入细分类（含「全部」） */
const INCOME_SUB_TABS = [
  { value: '', label: '全部' },
  ...INCOME_CATEGORIES.map((name) => ({ value: name, label: name })),
]

/** 旅行：单层分类 Tab */
const TRAVEL_FILTER_TABS = [
  { value: '', label: '全部' },
  ...CATEGORIES.map((name) => ({ value: name, label: name })),
]

const EMPTY_SUB_TABS: { value: string; label: string }[] = []

/**
 * 足迹里打开的单条行程：分类筛选、结算、导出、长按菜单和记一笔入口。
 * 日常首页（variant=daily-home）复用同一套筛选/汇总/列表，无返回、带时间筛选入口。
 * 不在整页绑左右滑切手势，避免与列表左滑删除冲突。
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
  variant = 'trip',
  homeTitle,
  dateRange,
  dateRangeLabel,
  onOpenDateRange,
}: {
  tripName: string
  expenses: Expense[]
  /** 账本全部账单：日常月度小结找上月同名行程 */
  ledgerExpenses?: Expense[]
  /** 行程预算（正数，基准币）；null/未设则不显示进度条 */
  budget: number | null
  onBack: () => void
  onExport: () => void
  /** 打开记一笔；日常账本可带预选收支 */
  onAdd: (category?: string, transactionType?: TransactionType) => void
  onEdit: (id: string) => void
  /** 长按菜单「复制为新账单」→ 跳转记账页并回填 */
  onCopy?: (id: string) => void
  onDelete: (id: string) => void
  onDeleteMany: (ids: string[]) => Promise<void>
  /** 下拉刷新：重拉当前账本账单（含本行程） */
  onRefresh: () => Promise<void>
  /** trip=行程详情；daily-home=日常账本首页流水 */
  variant?: 'trip' | 'daily-home'
  /** 日常首页标题（账本名） */
  homeTitle?: string
  /** 日常首页全局时间范围（图表聚合最高优先级） */
  dateRange?: DateRange
  /** 日常首页当前时间范围文案 */
  dateRangeLabel?: string
  /** 打开全局时间筛选面板 */
  onOpenDateRange?: () => void
}) {
  const { currentSpace } = useCurrentSpace()
  const isDailyHome = variant === 'daily-home'
  const isDailySpace = isDailyHome || currentSpace?.spaceType === 'daily'
  /** 日常一级筛选；旅行不用 */
  const [detailTx, setDetailTx] = useState<'' | 'expense' | 'income'>('')
  /** 细分类 / 旅行单层分类 */
  const [detailSub, setDetailSub] = useState<string>('')
  /** 日常按日筛选：YYYY-MM-DD；空 = 不限日（跨 Tab 保持） */
  const [detailDay, setDetailDay] = useState<string>('')
  /** 日常默认「按日」；旅行账本不走洞察分段 */
  const [insightView, setInsightView] = useState<DailyInsightView>('day')
  const [sortBy, setSortBy] = useState<ExpenseSortBy>(loadExpenseSortPref)
  const [swipeResetKey, setSwipeResetKey] = useState(0)
  const [settlementOpen, setSettlementOpen] = useState(false)
  const [settlementEnabled, setSettlementEnabled] = useState(loadSettlementEnabled)

  /** 仅支出/收入一级才展示二级栏；「全部」彻底隐藏 */
  const showDailySubTabs = isDailySpace && detailTx !== ''
  const dailySubTabs =
    detailTx === 'income'
      ? INCOME_SUB_TABS
      : detailTx === 'expense'
        ? EXPENSE_SUB_TABS
        : EMPTY_SUB_TABS

  // 切一级后：二级默认「全部」；非法细分类回落
  useEffect(() => {
    if (!isDailySpace) return
    if (!showDailySubTabs) {
      if (detailSub) setDetailSub('')
      return
    }
    const allowed = new Set(dailySubTabs.map((tab) => tab.value))
    if (!allowed.has(detailSub)) setDetailSub('')
  }, [isDailySpace, showDailySubTabs, dailySubTabs, detailSub])

  /** 双重过滤：先 transactionType，再 category；日常可再按日；旅行仅 category */
  const filteredList = useMemo(() => {
    const filtered = expenses.filter((expense) => {
      if (isDailySpace) {
        if (detailTx === 'expense' && expense.transactionType === 'income') {
          return false
        }
        if (detailTx === 'income' && expense.transactionType !== 'income') {
          return false
        }
        // 「全部」一级不套细分类；支出/收入下才按二级筛
        if (detailTx && detailSub && expense.category !== detailSub) {
          return false
        }
        if (detailDay && expense.date.slice(0, 10) !== detailDay) {
          return false
        }
        return true
      }
      if (detailSub && expense.category !== detailSub) return false
      return true
    })
    return sortExpensesBy(filtered, sortBy)
  }, [detailTx, detailSub, detailDay, expenses, isDailySpace, sortBy])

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

  function switchTx(next: '' | 'expense' | 'income') {
    if (next === detailTx) return
    setDetailTx(next)
    setDetailSub('')
    if (next === 'income') {
      // 收入无按日：停在按日则回落构成
      if (insightView === 'day') setInsightView('pie')
    } else if (detailDay) {
      // 全部/支出：有选日则回到按日高亮
      setInsightView('day')
    }
    setSwipeResetKey((key) => key + 1)
  }

  // 收入 Tab 兜底：禁止停留在按日
  useEffect(() => {
    if (detailTx !== 'income') return
    if (insightView === 'day') setInsightView('pie')
  }, [detailTx, insightView])

  // 日常短区间：默认高亮今天（不覆盖用户已选）
  useEffect(() => {
    if (!isDailySpace || !dateRange) return
    const today = localTodayIso()
    if (!isDateInRange(today, dateRange)) return
    setDetailDay((prev) => prev || today)
  }, [isDailySpace, dateRange])

  // 全局区间变化：选中日若不在新区间内则清空
  useEffect(() => {
    if (!dateRange || !detailDay) return
    if (!isDateInRange(detailDay, dateRange)) setDetailDay('')
  }, [dateRange, detailDay])

  /**
   * 细分类切换。日常从汇总构成点分类时：若仍停在「全部」，
   * 必须先切到支出/收入一级，否则 useEffect 会立刻清空 detailSub（表现为闪一下）。
   */
  function switchSub(next: string) {
    if (isDailySpace && next) {
      const isIncomeCat = (INCOME_CATEGORIES as readonly string[]).includes(next)
      const nextTx: 'expense' | 'income' =
        detailTx === 'income' && isIncomeCat ? 'income' : 'expense'
      const txChanged = detailTx !== nextTx
      const subChanged = detailSub !== next
      if (!txChanged && !subChanged) return
      if (txChanged) setDetailTx(nextTx)
      if (subChanged) setDetailSub(next)
      setSwipeResetKey((key) => key + 1)
      return
    }
    if (next === detailSub) return
    setDetailSub(next)
    setSwipeResetKey((key) => key + 1)
  }

  /** 一级 / 二级 / 按日 任一非默认即视为已筛选 */
  const hasDetailFilter =
    detailTx !== '' || detailSub !== '' || detailDay !== ''

  /** 清空筛选：日常回按日并高亮今天；旅行回总览 */
  const clearDetailFilters = useCallback(() => {
    setDetailTx('')
    setDetailSub('')
    if (isDailySpace && dateRange) {
      const today = localTodayIso()
      setDetailDay(isDateInRange(today, dateRange) ? today : '')
      setInsightView('day')
    } else {
      setDetailDay('')
      setInsightView('pie')
    }
    setSwipeResetKey((key) => key + 1)
  }, [isDailySpace, dateRange])

  /** 按日图选日：筛列表；再点同一天则取消按日 */
  function selectHeatDay(isoDay: string) {
    setDetailDay((prev) => (prev === isoDay ? '' : isoDay))
    setSwipeResetKey((key) => key + 1)
  }

  /**
   * 返回：有筛选先清空；已是总览才真正退出详情。
   * 日常首页无「退出行程」，无筛选时不动作。
   * 左上角与系统返回键共用（系统键经 registerModalDismiss）。
   */
  function handleBack() {
    if (hasDetailFilter) {
      clearDetailFilters()
      return
    }
    if (isDailyHome) return
    onBack()
  }

  // 有筛选且非多选时注册返回闸门，硬件返回优先清筛选
  useEffect(() => {
    if (!hasDetailFilter || select.selectMode) return
    return registerModalDismiss(clearDetailFilters)
  }, [hasDetailFilter, select.selectMode, clearDetailFilters])

  async function confirmBatchDelete() {
    if (select.batchDeleting || select.selectedCount === 0) return
    const ids = itemIds.filter((id) => select.selectedIds.has(id))
    if (ids.length === 0) return
    select.setBatchDeleting(true)
    try {
      await onDeleteMany(ids)
      select.setConfirmOpen(false)
      select.exitSelectMode()
      showToast('已成功删除')
    } catch (error) {
      showToast(
        error instanceof Error ? `删除失败，请重试：${error.message}` : '删除失败，请重试',
      )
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
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 顶栏固定在 PTR 外，下拉只带动下方汇总与列表；分类仅点击切换 */}
      <header
        className="z-40 shrink-0 space-y-2 bg-canvas pb-2"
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
              {isDailyHome ? (
                <span className="w-11 shrink-0" aria-hidden="true" />
              ) : (
                <BackButton onClick={handleBack} />
              )}
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1">
                  {!isDailyHome && settlementEnabled ? (
                    <button
                      type="button"
                      className="flex h-11 min-w-11 flex-col items-center justify-center gap-0.5 px-1.5 text-ink-soft transition-opacity active:opacity-70"
                      onClick={() => setSettlementOpen(true)}
                    >
                      <SettleIcon />
                      <span className="text-[10px] font-light leading-none">结算</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="flex h-11 min-w-11 flex-col items-center justify-center gap-0.5 px-1.5 text-ink-soft transition-opacity active:opacity-70"
                    onClick={onExport}
                  >
                    <ExportNavIcon />
                    <span className="text-[10px] font-light leading-none">导出</span>
                  </button>
                </div>
                {isDailySpace ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="rounded-full bg-ink px-2.5 py-1.5 text-xs font-light text-white transition-opacity active:opacity-80"
                      onClick={() => onAdd(undefined, 'expense')}
                    >
                      + 支出
                    </button>
                    <button
                      type="button"
                      className="rounded-full border border-ink/25 bg-white px-2.5 py-1.5 text-xs font-light text-ink transition-opacity active:opacity-80"
                      onClick={() => onAdd(undefined, 'income')}
                    >
                      + 收入
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="rounded-full bg-ink px-3.5 py-1.5 text-sm font-light text-white transition-opacity active:opacity-80"
                    onClick={() => onAdd(detailSub || undefined)}
                  >
                    + 记一笔
                  </button>
                )}
              </div>
            </div>
            <div className={`px-6 ${showDailySubTabs ? 'space-y-2' : 'space-y-1.5'}`}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="min-w-0 truncate text-xl font-extralight tracking-wide text-ink">
                  {isDailyHome
                    ? homeTitle?.trim() || '日常账本'
                    : normalizeTripName(tripName)}
                </h2>
                {isDailyHome && onOpenDateRange ? (
                  <button
                    type="button"
                    className="relative shrink-0 overflow-hidden rounded-full border border-line bg-white px-3 py-1.5 text-xs font-light text-ink-soft transition-opacity active:opacity-80"
                    onClick={onOpenDateRange}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={dateRangeLabel || 'range'}
                        className="block tabular-nums"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.22, ease: 'easeOut' }}
                      >
                        {dateRangeLabel || '筛选时间'}
                      </motion.span>
                    </AnimatePresence>
                  </button>
                ) : null}
              </div>
              {isDailySpace ? (
                <>
                  <div className="flex w-full items-center justify-between">
                    {DAILY_TX_TABS.map((tab) => {
                      const selected = detailTx === tab.value
                      return (
                        <button
                          key={tab.value || 'all'}
                          type="button"
                          className={`relative flex min-h-9 flex-1 flex-col items-center justify-end pb-1.5 text-[13px] font-light tracking-tight transition-colors duration-[450ms] ease-in-out ${
                            selected
                              ? 'font-medium text-ink'
                              : 'text-mute-soft'
                          }`}
                          onClick={() => switchTx(tab.value)}
                        >
                          <span className="whitespace-nowrap">{tab.label}</span>
                          <span
                            aria-hidden="true"
                            className={`mt-1 h-0.5 w-4 rounded-full transition-opacity duration-[450ms] ease-in-out ${
                              selected
                                ? 'bg-ink opacity-100'
                                : 'opacity-0'
                            }`}
                          />
                        </button>
                      )
                    })}
                  </div>
                  {showDailySubTabs ? (
                    <div className="relative">
                      <div className="flex gap-1 overflow-x-auto pb-0.5 pr-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {dailySubTabs.map((tab) => {
                          const selected = detailSub === tab.value
                          return (
                            <button
                              key={`sub-${tab.value || 'all'}`}
                              type="button"
                              className={`relative shrink-0 px-2.5 pb-1.5 text-[12px] font-light tracking-tight transition-colors duration-[450ms] ease-in-out ${
                                selected
                                  ? 'font-medium text-ink'
                                  : 'text-mute-soft'
                              }`}
                              onClick={() => switchSub(tab.value)}
                            >
                              <span className="whitespace-nowrap">
                                {tab.label}
                              </span>
                              <span
                                aria-hidden="true"
                                className={`absolute bottom-0 left-1/2 h-0.5 w-3.5 -translate-x-1/2 rounded-full transition-opacity duration-[450ms] ease-in-out ${
                                  selected
                                    ? 'bg-ink opacity-100'
                                    : 'opacity-0'
                                }`}
                              />
                            </button>
                          )
                        })}
                      </div>
                      {/* 右侧淡出：暗示可横滑看更多，避免生硬截断 */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-canvas to-transparent"
                      />
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="flex w-full items-center justify-between">
                  {TRAVEL_FILTER_TABS.map((tab) => {
                    const selected = detailSub === tab.value
                    return (
                      <button
                        key={tab.value || 'all'}
                        type="button"
                        className={`relative flex min-h-9 flex-1 flex-col items-center justify-end pb-1.5 text-[13px] font-light tracking-tight transition-colors duration-[450ms] ease-in-out ${
                          selected
                            ? 'font-medium text-ink'
                            : 'text-mute-soft'
                        }`}
                        onClick={() => switchSub(tab.value)}
                      >
                        <span className="whitespace-nowrap">{tab.label}</span>
                        <span
                          aria-hidden="true"
                          className={`mt-1 h-0.5 w-4 rounded-full transition-opacity duration-[450ms] ease-in-out ${
                            selected
                              ? 'bg-ink opacity-100'
                              : 'opacity-0'
                          }`}
                        />
                      </button>
                    )
                  })}
                </div>
              )}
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
          key={`${detailTx || 'all'}-${detailSub || 'all'}`}
          className={`detail-fade-in-up flex flex-col gap-4 px-6 pb-4 ${
            select.selectMode ? 'pb-28' : ''
          }`}
        >
          {!select.selectMode ? (
            <div className="flex flex-col gap-1">
              <Summary
                tripName={tripName}
                expenses={expenses}
                ledgerExpenses={ledgerExpenses}
                budget={budget}
                selectedCategory={detailSub}
                transactionFilter={isDailySpace ? detailTx : ''}
                onSelectCategory={switchSub}
                selectedDay={isDailySpace ? detailDay : ''}
                onSelectDay={isDailySpace ? selectHeatDay : undefined}
                insightView={isDailySpace ? insightView : undefined}
                onInsightViewChange={
                  isDailySpace ? setInsightView : undefined
                }
                dateRange={isDailyHome ? dateRange : undefined}
              />
              <div className="flex justify-end py-0.5">
                <ExpenseSortToggle sortBy={sortBy} onToggle={toggleSortBy} />
              </div>
            </div>
          ) : null}
          <div className="flex flex-col">
            {(detailTx || detailSub || detailDay) &&
            filteredList.length === 0 ? (
              <div
                key={`empty-${detailTx}-${detailSub}-${detailDay}`}
                className="soft-enter"
              >
                <EmptyState
                  illustration="leaf"
                  title={
                    detailDay ? '这一天还很安静' : '这里空空如也'
                  }
                  hint={
                    detailDay
                      ? '该日暂无流水记录'
                      : '换个筛选，或者去记一笔吧'
                  }
                />
              </div>
            ) : (
              <div
                key={`list-${detailTx || 'all'}-${detailSub || 'all'}-${detailDay || 'day'}-${sortBy}`}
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
                  <p className="mt-8 mb-12 text-center text-[11px] font-light tracking-wide text-stone-300/80">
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
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-mute-soft">
          确认删除选中的 {select.selectedCount} 笔账单吗？数据无法恢复。
        </p>
      </BatchDeleteConfirmModal>

      <SettlementModal
        open={settlementOpen && !select.selectMode}
        tripName={tripName}
        expenses={expenses}
        onClose={() => setSettlementOpen(false)}
      />

      {/* 与 AppMain isDeleting 双保险：批量删时锁屏 */}
      <BusyOverlay
        open={select.batchDeleting}
        message="正在清理数据，请稍候..."
      />
    </div>
  )
}
