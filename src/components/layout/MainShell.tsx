import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import PullToRefresh from 'react-simple-pull-to-refresh'
import type { ExpenseDraft } from '@/api/expenses'
import { pb } from '@/api/pocketbase'
import type { SpaceInfo } from '@/api/spaces'
import { ledgerDisplayTitle } from '@/components/business/ledger/types'
import BottomNav from '@/components/layout/BottomNav'
import type { TabId } from '@/components/layout/BottomNav'
import ExpenseForm from '@/components/business/expense/ExpenseForm'
import { ExpenseHistoryHeaderButton } from '@/components/business/expense/ExpenseHistorySheet'
import LedgerPage from '@/pages/LedgerPage'
import Settings from '@/pages/Settings'
import TripCovers from '@/components/business/trip/TripCovers'
import type { TripOverview } from '@/utils/tripOverview'
import type { ExpenseCopySeed } from '@/components/business/expense/expenseCopySeed'
import type { Category, Expense, TransactionType } from '@/types'
import { EntryHeader } from '@/components/layout/EntryHeader'
import { FootprintHeader } from '@/components/layout/FootprintHeader'
import {
  PullRefreshHint,
  PullRefreshRefreshing,
} from '@/components/layout/PullRefreshIndicator'
import { DailyLedgerPage } from '@/pages/DailyLedgerPage'
import { TripDetail } from '@/pages/TripDetail'
import { VerifyBanner } from '@/components/layout/VerifyBanner'
import BackButton from '@/components/ui/BackButton'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'

type TripChoice = { name: string; dates: string[] }

/**
 * @description 二级表单页挂载后短时锁定指针，吞掉来自上一页的幽灵点击
 */
function FormPageInteractionGate({
  lockKey,
  children,
}: {
  lockKey: string
  children: ReactNode
}) {
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    setIsReady(false)
    const timer = window.setTimeout(() => setIsReady(true), 300)
    return () => window.clearTimeout(timer)
  }, [lockKey])

  return (
    <div
      className={isReady ? undefined : 'pointer-events-none'}
      aria-busy={!isReady}
    >
      {children}
    </div>
  )
}

type MainShellProps = {
  spaces: SpaceInfo[]
  currentSpaceId: string | null
  spaceMemberCount: number
  spaceReady: boolean
  loading: boolean
  loadError: string
  onRetry: () => void
  activeTab: TabId
  isKeyboardOpen: boolean
  showTripDetail: boolean
  expenses: Expense[]
  expensesLoading: boolean
  tripChoices: TripChoice[]
  currentTrip: string | null
  entryTripOverview: TripOverview | null
  editing: Expense | undefined
  editingId: string | null
  listComposer: boolean
  /** 从行程明细带入的默认分类；仅明细内新建表单使用 */
  composeCategory: Category | null
  /** 日常账本「+ 支出 / + 收入」预选收支 */
  composeTransactionType?: TransactionType | null
  /** 明细「复制为新账单」带到记账页的种子 */
  entryCopySeed?: ExpenseCopySeed | null
  /** 复制次数，用于 remount 记账表单 */
  entryCopyNonce?: number
  onCopySeedConsumed?: () => void
  /** 明细长按「复制为新账单」 */
  onCopyExpense?: (id: string) => void
  selectedTrip: string | null
  listedExpenses: Expense[]
  formRef: RefObject<HTMLDivElement | null>
  onLogout: () => void
  onSelectTrip: (name: string) => void
  onCreateTrip: (name: string, budget?: number | null) => void
  /** 行程名 → 预算；详情 Summary 进度条用 */
  tripBudgets: Record<string, number | null>
  /** 行程名 → 服务端创建时间（足迹封面按创建时间排序） */
  tripCreated: Record<string, string>
  onAddExpense: (draft: ExpenseDraft) => void | boolean | Promise<void | boolean>
  onCancelListForm: () => void
  onUpdateExpense: (draft: ExpenseDraft) => void
  onListAddExpense: (draft: ExpenseDraft) => void
  onCloseTrip: () => void
  onExportListed: () => void
  onAddToTrip: (category?: string, transactionType?: TransactionType) => void
  onEdit: (id: string) => void
  onDeleteExpense: (id: string) => void | Promise<void>
  onDeleteExpenses: (ids: string[]) => Promise<void>
  onExportAll: () => void
  /** 导出指定账单行（日常二级页按选定区间拉数后导出） */
  onExportRows: (rows: Expense[]) => void | Promise<void>
  onExportTrip: (tripName: string) => void
  onImportFile: (file: File) => void | Promise<void>
  onOpenTrip: (tripName: string) => void
  /** 记账页统计条：切到明细并打开该行程/日常详情。 */
  onNavigateToTripDetail: (tripName: string) => void
  onTabChange: (tab: TabId) => void
  onRenameTrip: (
    oldName: string,
    newName: string,
    budget?: number | null,
  ) => Promise<void>
  onDeleteTrip: (name: string) => Promise<void>
  onDeleteTrips: (names: string[]) => Promise<void>
  onRefreshTrips: () => Promise<void>
  /**
   * 日常流水分页/统计区间结果合并进全局 expenses，
   * 保证编辑/删除/复制仍能按 id 命中。
   */
  onMergeExpenses: (rows: Expense[]) => void
}

/**
 * 主界面可视壳：顶栏/Tab 内容区/底栏。状态与请求仍由 App 装配的 hooks 提供。
 */
export function MainShell({
  spaces,
  currentSpaceId,
  spaceMemberCount,
  spaceReady,
  loading,
  loadError,
  onRetry,
  activeTab,
  isKeyboardOpen,
  showTripDetail,
  expenses,
  expensesLoading,
  tripChoices,
  currentTrip,
  entryTripOverview,
  editing: editingExpense,
  editingId,
  listComposer,
  composeCategory,
  composeTransactionType = null,
  entryCopySeed = null,
  entryCopyNonce = 0,
  onCopySeedConsumed,
  onCopyExpense,
  selectedTrip,
  listedExpenses,
  formRef,
  onLogout,
  onSelectTrip,
  onCreateTrip,
  tripBudgets,
  tripCreated,
  onAddExpense,
  onCancelListForm,
  onUpdateExpense,
  onListAddExpense,
  onCloseTrip,
  onExportListed,
  onAddToTrip,
  onEdit,
  onDeleteExpense,
  onDeleteExpenses,
  onExportAll,
  onExportRows,
  onExportTrip,
  onImportFile,
  onOpenTrip,
  onNavigateToTripDetail,
  onTabChange,
  onRenameTrip,
  onDeleteTrip,
  onDeleteTrips,
  onRefreshTrips,
  onMergeExpenses,
}: MainShellProps) {
  const [tripSelectMode, setTripSelectMode] = useState(false)
  const [tripSearchOpen, setTripSearchOpen] = useState(false)
  const [tripSearchQuery, setTripSearchQuery] = useState('')
  const debouncedTripSearch = useDebouncedValue(tripSearchQuery, 300)
  /** 清空时立刻恢复全量；有字时走 300ms 防抖 */
  const tripFilterQuery =
    tripSearchQuery.trim() === '' ? '' : debouncedTripSearch
  const enterTripManageRef = useRef<(() => void) | null>(null)
  /** 日常账本：无行程卡片，首页直接流水 */
  const isDailySpace =
    spaces.find((item) => item.id === currentSpaceId)?.spaceType === 'daily'
  const currentSpaceLabel = ledgerDisplayTitle(
    spaces.find((item) => item.id === currentSpaceId) ?? {},
    String(pb.authStore.record?.id ?? ''),
  )
  // 日常明细表面（含编辑中）：始终锁壳层滚动，避免返回后 unlock 整页缩进
  const isDailyListSurface = isDailySpace && activeTab === 'list'
  // 日常明细首页（非编辑）：有底栏的流水/统计
  const isDailyLedgerHome =
    isDailyListSurface && !editingExpense && !listComposer
  // 旅行足迹封面列表：顶栏固定 + 列表区下拉刷新，外层禁用整页滚动
  const isFootprintOverview =
    !isDailySpace &&
    activeTab === 'list' &&
    !selectedTrip &&
    !editingExpense &&
    !listComposer
  // 行程详情：顶栏固定 + 内容区 PTR，外层禁用整页滚动
  const isTripDetailView =
    activeTab === 'list' && Boolean(selectedTrip) && !editingExpense && !listComposer
  // 旅行行程详情 / 明细内编辑·记一笔：二级页，不渲染底栏
  const isSecondaryPage =
    showTripDetail || Boolean(editingExpense) || listComposer
  const showBottomNav = !isSecondaryPage && !isKeyboardOpen
  const lockShellScroll =
    activeTab === 'entry' ||
    activeTab === 'ledger' ||
    isFootprintOverview ||
    isDailyListSurface ||
    isTripDetailView ||
    Boolean(editingExpense || listComposer)

  function closeTripSearch() {
    setTripSearchOpen(false)
    setTripSearchQuery('')
  }

  useEffect(() => {
    if (!isFootprintOverview) {
      setTripSelectMode(false)
      closeTripSearch()
    }
  }, [isFootprintOverview])

  useEffect(() => {
    if (tripSelectMode) closeTripSearch()
  }, [tripSelectMode])

  /** 明细搜索展开时接管物理返回键：先收起搜索，不切 Tab / 不退出 */
  useEffect(() => {
    if (!tripSearchOpen) return
    return registerModalDismiss(closeTripSearch)
  }, [tripSearchOpen])

  return (
    <div className="paper-ledger mx-auto flex h-[100dvh] max-w-lg flex-col overflow-hidden text-ink-body">
      {/*
        主 Tab：底距 = --bottom-nav-offset（底栏 h-16 + 安全区）。
        二级页无底栏：只留安全区 + 少量余量，列表末条不被 Home Indicator 挡住。
        键盘打开时底栏不渲染，记账页 pb 收得很小。
      */}
      <div
        className={`min-h-0 flex-1 overflow-x-hidden ${
          lockShellScroll
            ? 'flex flex-col overflow-hidden'
            : 'overflow-y-auto overscroll-y-contain'
        } ${
          showTripDetail ||
          isDailyLedgerHome ||
          activeTab === 'ledger' ||
          activeTab === 'settings'
            ? 'px-0'
            : activeTab === 'entry'
              ? 'px-5'
              : 'px-6'
        } ${
          isKeyboardOpen
            ? activeTab === 'entry'
              ? 'pb-2'
              : 'pb-6'
            : showBottomNav
              ? 'pb-[var(--bottom-nav-offset)]'
              : 'pb-[max(2.5rem,calc(env(safe-area-inset-bottom)+1rem),calc(var(--sab,0px)+1rem))]'
        }`}
      >
        <div
          key={activeTab}
          className={`page-enter min-h-0 ${
            lockShellScroll ? 'flex h-full min-h-0 flex-1 flex-col' : ''
          }`}
        >
          {activeTab === 'settings' ? <Settings onLogout={onLogout} /> : null}
          {activeTab === 'ledger' ? <LedgerPage /> : null}
          {activeTab === 'settings' || activeTab === 'ledger' ? null : loadError ? (
            // 1.75rem：无安全区时的顶距兜底；5rem：把错误文案从状态栏下移到接近视觉中心
            <div
              key="shell-error"
              className="soft-enter space-y-4 pt-20 text-center"
              style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 5rem)' }}
            >
              <p className="text-sm font-light text-mute-warm">加载失败：{loadError}</p>
              <button
                type="button"
                className="text-sm font-light text-ink underline-offset-2 active:opacity-70"
                onClick={onRetry}
              >
                点击重试
              </button>
            </div>
          ) : !spaceReady || (loading && !currentSpaceId) ? (
            // 与失败态相同的 1.75rem + 5rem，让「同步中」和「加载失败」停在同一高度。
            <div
              key="shell-loading"
              className="soft-enter space-y-4 text-center"
              style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 5rem)' }}
            >
              <p className="text-sm font-light text-mute-warm">同步中…</p>
              <button
                type="button"
                className="text-sm font-light text-ink underline-offset-2 active:opacity-70"
                onClick={onRetry}
              >
                点击重试
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'entry' ? (
                <div
                  className="flex min-h-0 flex-1 flex-col overflow-hidden"
                  // 1.75rem：记一笔页没有 sticky 顶栏时，自己补上状态栏兜底
                  style={{ paddingTop: 'var(--sat, 1.75rem)' }}
                >
                  <div className="shrink-0 space-y-1.5">
                    <EntryHeader
                      trips={tripChoices.map((trip) => trip.name)}
                      currentTrip={currentTrip}
                      syncing={expensesLoading}
                      onSelectTrip={onSelectTrip}
                      onCreateTrip={onCreateTrip}
                      dailyMode={isDailySpace}
                    />
                    <VerifyBanner />
                  </div>
                  <ExpenseForm
                    key={
                      entryCopyNonce > 0
                        ? `entry-copy-${entryCopyNonce}-${currentSpaceId ?? 'none'}`
                        : `entry-new-${currentSpaceId ?? 'none'}`
                    }
                    fillHeight
                    isKeyboardOpen={isKeyboardOpen}
                    trips={tripChoices}
                    currentTrip={currentTrip}
                    copySeed={entryCopySeed}
                    onCopySeedConsumed={onCopySeedConsumed}
                    tripOverview={entryTripOverview}
                    onNavigateToTripDetail={onNavigateToTripDetail}
                    onSubmit={onAddExpense}
                  />
                </div>
              ) : null}
              {activeTab === 'list' ? (
                <>
                  {/*
                    日常明细保活：编辑/记一笔时只隐藏，不卸载。
                    避免返回时 trip-view 动画重播 + 列表清空导致整页缩小闪烁。
                  */}
                  {isDailySpace ? (
                    <div
                      className={
                        editingExpense || listComposer
                          ? 'hidden'
                          : 'flex min-h-0 flex-1 flex-col'
                      }
                      aria-hidden={Boolean(editingExpense || listComposer)}
                    >
                      <DailyLedgerPage
                        spaceId={currentSpaceId}
                        spaceLabel={currentSpaceLabel}
                        dormant={Boolean(editingExpense || listComposer)}
                        onMergeExpenses={onMergeExpenses}
                        onExport={onExportRows}
                        onImportFile={onImportFile}
                        onAdd={onAddToTrip}
                        onEdit={onEdit}
                        onCopy={onCopyExpense}
                        onDelete={onDeleteExpense}
                        onDeleteMany={onDeleteExpenses}
                        onRefresh={onRefreshTrips}
                      />
                    </div>
                  ) : null}

                  {editingExpense || listComposer ? (
                    // 日常编辑不用 trip-view 入场动画，避免与保活明细叠出「整页缩小」错觉
                    <div
                      className={
                        isDailySpace
                          ? 'flex min-h-0 flex-1 flex-col space-y-6'
                          : 'trip-view flex min-h-0 flex-1 flex-col space-y-6'
                      }
                    >
                      <FormPageInteractionGate
                        lockKey={
                          editingId ??
                          `compose-${selectedTrip ?? 'new'}-${composeCategory ?? 'default'}-${composeTransactionType ?? 'expense'}`
                        }
                      >
                        <div
                          className="space-y-6"
                          // 1.75rem：足迹编辑/记一笔同样补状态栏，避免标题钻进刘海
                          style={{ paddingTop: 'var(--sat, 1.75rem)' }}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <BackButton onClick={onCancelListForm} />
                            <h2 className="text-base font-light text-ink">
                              {editingExpense
                                ? '编辑账单'
                                : composeTransactionType === 'income'
                                  ? '记一笔收入'
                                  : composeTransactionType === 'expense'
                                    ? '记一笔支出'
                                    : '记一笔'}
                            </h2>
                            {editingExpense && !editingExpense.isPending ? (
                              <ExpenseHistoryHeaderButton expenseId={editingExpense.id} />
                            ) : (
                              <span className="w-11 shrink-0" aria-hidden="true" />
                            )}
                          </div>
                          <div ref={formRef}>
                            <ExpenseForm
                              key={
                                editingId ??
                                `compose-${currentSpaceId ?? 'none'}-${selectedTrip ?? 'new'}-${composeCategory ?? 'default'}-${composeTransactionType ?? 'expense'}`
                              }
                              initial={editingExpense}
                              preferredCategory={
                                editingExpense ? undefined : composeCategory ?? undefined
                              }
                              preferredTransactionType={
                                editingExpense
                                  ? undefined
                                  : composeTransactionType ?? undefined
                              }
                              trips={tripChoices}
                              currentTrip={selectedTrip ?? currentTrip}
                              onSubmit={editingId ? onUpdateExpense : onListAddExpense}
                            />
                          </div>
                        </div>
                      </FormPageInteractionGate>
                    </div>
                  ) : !isDailySpace && selectedTrip ? (
                    <div
                      key={selectedTrip}
                      className="trip-view flex min-h-0 flex-1 flex-col"
                    >
                      <TripDetail
                        tripName={selectedTrip}
                        expenses={listedExpenses}
                        ledgerExpenses={expenses}
                        budget={tripBudgets[selectedTrip] ?? null}
                        onBack={onCloseTrip}
                        onExport={onExportListed}
                        onAdd={onAddToTrip}
                        onEdit={onEdit}
                        onCopy={onCopyExpense}
                        onDelete={onDeleteExpense}
                        onDeleteMany={onDeleteExpenses}
                        onRefresh={onRefreshTrips}
                      />
                    </div>
                  ) : !isDailySpace ? (
                    <div
                      key="overview"
                      className="trip-view flex min-h-0 flex-1 flex-col"
                    >
                      {!tripSelectMode ? (
                        <div className="shrink-0">
                          <FootprintHeader
                            spaceLabel={currentSpaceLabel}
                            memberCount={spaceMemberCount}
                            onExport={onExportAll}
                            onImportFile={onImportFile}
                            onManage={() => enterTripManageRef.current?.()}
                            onCreateTrip={onCreateTrip}
                            showCreateTrip
                            searchOpen={tripSearchOpen}
                            searchQuery={tripSearchQuery}
                            onSearchQueryChange={setTripSearchQuery}
                            onOpenSearch={() => setTripSearchOpen(true)}
                            onCancelSearch={closeTripSearch}
                          />
                          <VerifyBanner />
                        </div>
                      ) : null}
                      <PullToRefresh
                        onRefresh={onRefreshTrips}
                        isPullable={!tripSelectMode}
                        pullingContent={<PullRefreshHint />}
                        refreshingContent={<PullRefreshRefreshing />}
                        pullDownThreshold={68}
                        maxPullDownDistance={96}
                        resistance={1.4}
                        backgroundColor="transparent"
                        className="ledger-ptr min-h-0 flex-1"
                      >
                        <div className="pb-2">
                          <TripCovers
                            trips={tripChoices}
                            expenses={expenses}
                            tripBudgets={tripBudgets}
                            tripCreated={tripCreated}
                            searchQuery={tripFilterQuery}
                            onSelect={onOpenTrip}
                            onGoEntry={() => onTabChange('entry')}
                            onRenameTrip={onRenameTrip}
                            onDeleteTrip={onDeleteTrip}
                            onDeleteTrips={onDeleteTrips}
                            onExportTrip={onExportTrip}
                            onSelectModeChange={setTripSelectMode}
                            onProvideEnterManage={(enter) => {
                              enterTripManageRef.current = enter
                            }}
                          />
                        </div>
                      </PullToRefresh>
                    </div>
                  ) : null}
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
      {showBottomNav ? (
        <BottomNav
          activeTab={activeTab}
          onChange={onTabChange}
          spaceType={isDailySpace ? 'daily' : 'travel'}
        />
      ) : null}
    </div>
  )
}
