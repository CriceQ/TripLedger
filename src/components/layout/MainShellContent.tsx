// size-exempt: 主壳各 Tab 路由与二级页保活布局一体迁自 MainShell，强相关不宜再拆
/**
 * @file MainShell 主内容区
 * @description 设置/账本/加载失败/记一笔/明细各 Tab 渲染，原样迁自 MainShell（不改状态流转）。
 */
import type { RefObject } from 'react'
import PullToRefresh from 'react-simple-pull-to-refresh'
import type { ExpenseDraft } from '@/api/expenses'
import ExpenseForm from '@/components/business/expense/ExpenseForm'
import { ExpenseHistoryHeaderButton } from '@/components/business/expense/ExpenseHistorySheet'
import type { ExpenseCopySeed } from '@/components/business/expense/expenseCopySeed'
import TripCovers from '@/components/business/trip/TripCovers'
import type { TabId } from '@/components/layout/BottomNav'
import { EntryHeader } from '@/components/layout/EntryHeader'
import FormPageInteractionGate from '@/components/layout/FormPageInteractionGate'
import { FootprintHeader } from '@/components/layout/FootprintHeader'
import {
  PullRefreshHint,
  PullRefreshRefreshing,
} from '@/components/layout/PullRefreshIndicator'
import { VerifyBanner } from '@/components/layout/VerifyBanner'
import BackButton from '@/components/ui/BackButton'
import { DailyLedgerPage } from '@/pages/DailyLedgerPage'
import LedgerPage from '@/pages/LedgerPage'
import Settings from '@/pages/Settings'
import { TripDetail } from '@/pages/TripDetail'
import type { Category, Expense, TransactionType } from '@/types'
import type { TripOverview } from '@/utils/tripOverview'

type TripChoice = { name: string; dates: string[] }

type Props = {
  activeTab: TabId
  lockShellScroll: boolean
  loadError: string
  spaceReady: boolean
  loading: boolean
  currentSpaceId: string | null
  onRetry: () => void
  onLogout: () => void
  isDailySpace: boolean
  isKeyboardOpen: boolean
  tripChoices: TripChoice[]
  currentTrip: string | null
  expensesLoading: boolean
  onSelectTrip: (name: string) => void
  onCreateTrip: (name: string, budget?: number | null) => void
  entryCopySeed: ExpenseCopySeed | null
  entryCopyNonce: number
  onCopySeedConsumed?: () => void
  entryTripOverview: TripOverview | null
  onNavigateToTripDetail: (tripName: string) => void
  onAddExpense: (draft: ExpenseDraft) => void | boolean | Promise<void | boolean>
  editingExpense: Expense | undefined
  editingId: string | null
  listComposer: boolean
  composeCategory: Category | null
  composeTransactionType: TransactionType | null
  selectedTrip: string | null
  listedExpenses: Expense[]
  expenses: Expense[]
  tripBudgets: Record<string, number | null>
  tripCreated: Record<string, string>
  formRef: RefObject<HTMLDivElement | null>
  currentSpaceLabel: string
  spaceMemberCount: number
  tripSelectMode: boolean
  tripSearchOpen: boolean
  tripSearchQuery: string
  tripFilterQuery: string
  enterTripManageRef: RefObject<(() => void) | null>
  onCancelListForm: () => void
  onUpdateExpense: (draft: ExpenseDraft) => void
  onListAddExpense: (draft: ExpenseDraft) => void
  onCloseTrip: () => void
  onExportListed: () => void
  onAddToTrip: (category?: string, transactionType?: TransactionType) => void
  onEdit: (id: string) => void
  onCopyExpense?: (id: string) => void
  onDeleteExpense: (id: string) => void | Promise<void>
  onDeleteExpenses: (ids: string[]) => Promise<void>
  onExportAll: () => void
  onExportRows: (rows: Expense[]) => void | Promise<void>
  onExportTrip: (tripName: string) => void
  onImportFile: (file: File) => void | Promise<void>
  onOpenTrip: (tripName: string) => void
  onTabChange: (tab: TabId) => void
  onRenameTrip: (
    oldName: string,
    newName: string,
    budget?: number | null,
  ) => Promise<void>
  onDeleteTrip: (name: string) => Promise<void>
  onDeleteTrips: (names: string[]) => Promise<void>
  onRefreshTrips: () => Promise<void>
  onMergeExpenses: (rows: Expense[]) => void
  setTripSelectMode: (value: boolean) => void
  setTripSearchQuery: (value: string) => void
  onOpenTripSearch: () => void
  onCancelTripSearch: () => void
}

/** @description Tab 内容路由（含加载/失败态） */
export default function MainShellContent(props: Props) {
  const {
    activeTab,
    lockShellScroll,
    loadError,
    spaceReady,
    loading,
    currentSpaceId,
    onRetry,
    onLogout,
    isDailySpace,
    isKeyboardOpen,
    tripChoices,
    currentTrip,
    expensesLoading,
    onSelectTrip,
    onCreateTrip,
    entryCopySeed,
    entryCopyNonce,
    onCopySeedConsumed,
    entryTripOverview,
    onNavigateToTripDetail,
    onAddExpense,
    editingExpense,
    editingId,
    listComposer,
    composeCategory,
    composeTransactionType,
    selectedTrip,
    listedExpenses,
    expenses,
    tripBudgets,
    tripCreated,
    formRef,
    currentSpaceLabel,
    spaceMemberCount,
    tripSelectMode,
    tripSearchOpen,
    tripSearchQuery,
    tripFilterQuery,
    enterTripManageRef,
    onCancelListForm,
    onUpdateExpense,
    onListAddExpense,
    onCloseTrip,
    onExportListed,
    onAddToTrip,
    onEdit,
    onCopyExpense,
    onDeleteExpense,
    onDeleteExpenses,
    onExportAll,
    onExportRows,
    onExportTrip,
    onImportFile,
    onOpenTrip,
    onTabChange,
    onRenameTrip,
    onDeleteTrip,
    onDeleteTrips,
    onRefreshTrips,
    onMergeExpenses,
    setTripSelectMode,
    setTripSearchQuery,
    onOpenTripSearch,
    onCancelTripSearch,
  } = props

  return (
    <div
      key={activeTab}
      className={`page-enter min-h-0 ${
        lockShellScroll ? 'flex h-full min-h-0 flex-1 flex-col' : ''
      }`}
    >
      {activeTab === 'settings' ? <Settings onLogout={onLogout} /> : null}
      {activeTab === 'ledger' ? <LedgerPage /> : null}
      {activeTab === 'settings' || activeTab === 'ledger' ? null : loadError ? (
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
                        onOpenSearch={onOpenTripSearch}
                        onCancelSearch={onCancelTripSearch}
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
  )
}
