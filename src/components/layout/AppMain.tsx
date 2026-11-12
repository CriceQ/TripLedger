// size-exempt: App 主流程编排（鉴权后壳层与记账导航）一体迁装，强相关不宜再拆
/**
 * @file 登录后主界面：账本会话 + 账单/行程控制器 + MainShell
 */
import { useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react'
import CenterModal from '@/components/ui/CenterModal'
import BusyOverlay from '@/components/ui/BusyOverlay'
import ImportOverlay from '@/components/ui/ImportOverlay'
import { MainShell } from '@/components/layout/MainShell'
import { CurrentSpaceProvider } from '@/hooks/useCurrentSpace'
import { useAppNavigation } from '@/hooks/useAppNavigation'
import { useExpensesController } from '@/hooks/useExpensesController'
import { useInviteJoinFlow } from '@/hooks/useInviteJoinFlow'
import { useTripsController } from '@/hooks/useTripsController'
import {
  useSpaceSession,
  type SpaceSessionTripsApi,
} from '@/hooks/useSpaceSession'
import { seedFromExpense } from '@/components/business/expense/expenseCopySeed'
import {
  DAILY_LEDGER_TRIP_NAME,
  isDateInRange,
  rangeThisMonth,
} from '@/utils/dailyLedger'
import { buildTripOverview } from '@/utils/tripOverview'
import { ensureGlobalExchangeRates } from '@/utils/fetchExchangeRate'

/**
 * 登录之后的主界面：账本与行程状态、四个 Tab、账单增删改查、离线队列和返回键。
 */
export default function AppMain({
  onSessionExpired,
  onLogout,
}: {
  onSessionExpired: () => void
  onLogout: () => void
}) {
  const nav = useAppNavigation()

  // expenses ↔ trips 互相依赖：用 ref 在同一次渲染里接上 chooseTrip / setSavedTrips / setTripBudgets。
  const chooseTripRef = useRef<(name: string | null) => void>(() => {})
  const setSavedTripsRef = useRef<Dispatch<SetStateAction<string[]>>>((_) => {})
  const setTripBudgetsRef = useRef<
    Dispatch<SetStateAction<Record<string, number | null>>>
  >((_) => {})
  const setTripCreatedRef = useRef<Dispatch<SetStateAction<Record<string, string>>>>(
    (_) => {},
  )

  const tripsApiRef = useRef<SpaceSessionTripsApi>({
    setExpenses: () => {},
    setSavedTrips: () => {},
    setTripBudgets: () => {},
    setTripCreated: () => {},
  })

  const session = useSpaceSession({
    onSessionExpired,
    onLogout,
    tripsApiRef,
  })

  const expensesSpaceType =
    session.spaces.find((item) => item.id === session.currentSpaceId)
      ?.spaceType === 'daily'
      ? 'daily'
      : 'travel'

  const expensesCtrl = useExpensesController({
    currentSpaceId: session.currentSpaceId,
    spaceType: expensesSpaceType,
    spaceReady: session.spaceReady,
    bootNonce: session.bootNonce,
    onSessionExpired,
    editingId: nav.editingId,
    selectedTrip: nav.selectedTrip,
    setEditingId: nav.setEditingId,
    setListComposer: nav.setListComposer,
    setComposeCategory: nav.setComposeCategory,
    setComposeTransactionType: nav.setComposeTransactionType,
    setSelectedTrip: nav.setSelectedTrip,
    setActiveTab: nav.setActiveTab,
    formRef: nav.formRef,
    chooseTrip: (name) => chooseTripRef.current(name),
    setSavedTrips: (value) => setSavedTripsRef.current(value),
    setTripBudgets: (value) => setTripBudgetsRef.current(value),
    setTripCreated: (value) => setTripCreatedRef.current(value),
    readNavState: nav.readNavState,
    setLoading: session.setLoading,
    setLoadError: session.setLoadError,
  })

  const tripsCtrl = useTripsController({
    currentSpaceId: session.currentSpaceId,
    spaceType: expensesSpaceType,
    expenses: expensesCtrl.expenses,
    setExpenses: expensesCtrl.setExpenses,
    selectedTrip: nav.selectedTrip,
    setSelectedTrip: nav.setSelectedTrip,
    readNavState: nav.readNavState,
    pushGuard: nav.pushGuard,
  })

  chooseTripRef.current = tripsCtrl.chooseTrip
  setSavedTripsRef.current = tripsCtrl.setSavedTrips
  setTripBudgetsRef.current = tripsCtrl.setTripBudgets
  setTripCreatedRef.current = tripsCtrl.setTripCreated
  tripsApiRef.current = {
    setExpenses: expensesCtrl.setExpenses,
    setSavedTrips: tripsCtrl.setSavedTrips,
    setTripBudgets: tripsCtrl.setTripBudgets,
    setTripCreated: tripsCtrl.setTripCreated,
  }

  // 启动时静默拉全局汇率（当日缓存则跳过）
  useEffect(() => {
    void ensureGlobalExchangeRates(false)
  }, [])

  const ensureDailyTripRef = useRef(tripsCtrl.ensureDailyLedgerTrip)
  ensureDailyTripRef.current = tripsCtrl.ensureDailyLedgerTrip

  // 日常账本：静默确保隐藏占位行程「日常」，供 PB tripName 必填
  useEffect(() => {
    if (!session.spaceReady || !session.currentSpaceId) return
    const isDaily =
      session.spaces.find((item) => item.id === session.currentSpaceId)
        ?.spaceType === 'daily'
    if (!isDaily) return
    void ensureDailyTripRef.current()
  }, [session.spaceReady, session.currentSpaceId, session.spaces])

  // 切到日常账本时收起行程详情（日常明细 Tab 直接流水，无行程卡片）
  useEffect(() => {
    const isDaily =
      session.spaces.find((item) => item.id === session.currentSpaceId)
        ?.spaceType === 'daily'
    if (!isDaily) return
    nav.setSelectedTrip(null)
  }, [session.currentSpaceId, session.spaces, nav.setSelectedTrip])

  const inviteJoin = useInviteJoinFlow({
    enabled: session.spaceReady,
    onSpaceJoined: session.handleSpaceJoined,
    onJoinedNavigate: () => nav.handleTabChange('ledger'),
  })

  // 找不到这条（已删除或刚换了账本）时当没有编辑对象，表单不会拿到一份 undefined 字段去渲染。
  const editing = nav.editingId
    ? expensesCtrl.expenses.find((expense) => expense.id === nav.editingId)
    : undefined

  const currentSpaceType =
    session.spaces.find((item) => item.id === session.currentSpaceId)
      ?.spaceType === 'daily'
      ? 'daily'
      : 'travel'

  const entryTripOverview = useMemo(() => {
    if (currentSpaceType === 'daily') {
      const month = rangeThisMonth()
      const inMonth = expensesCtrl.expenses.filter((row) =>
        isDateInRange(row.date, month),
      )
      return buildTripOverview(inMonth, DAILY_LEDGER_TRIP_NAME, 'daily')
    }
    return buildTripOverview(
      expensesCtrl.expenses,
      tripsCtrl.currentTrip,
      'travel',
    )
  }, [expensesCtrl.expenses, tripsCtrl.currentTrip, currentSpaceType])

  // 旅行行程详情才算二级页；日常占位行程名不得误藏底栏。
  const showTripDetail =
    currentSpaceType !== 'daily' &&
    nav.activeTab === 'list' &&
    Boolean(nav.selectedTrip) &&
    !editing &&
    !nav.listComposer

  return (
    <CurrentSpaceProvider
      spaces={session.spaces}
      currentSpaceId={session.currentSpaceId}
      chooseSpace={session.chooseSpace}
      switchSpace={session.switchSpace}
      onSpaceJoined={session.handleSpaceJoined}
      onLeaveSpace={session.handleLeaveSpace}
      onDissolveSpace={session.handleDissolveSpace}
      refreshSpaces={session.refreshSpaces}
    >
      <CenterModal
        open={inviteJoin.confirmOpen}
        title="确认加入账本"
        onClose={inviteJoin.dismissConfirm}
        onConfirm={() => {
          void inviteJoin.confirmJoin()
        }}
        confirmLabel="加入"
        confirmDisabled={inviteJoin.busy}
        dismissible={!inviteJoin.busy}
      >
        <p className="px-5 py-3 text-center text-sm font-light leading-relaxed text-mute-warm">
          确认加入该账本吗？
          {inviteJoin.pendingCode ? (
            <span className="mt-2 block tracking-[0.2em] text-ink">
              邀请码 {inviteJoin.pendingCode}
            </span>
          ) : null}
        </p>
      </CenterModal>
      <ImportOverlay
        open={expensesCtrl.isImporting}
        progress={expensesCtrl.importProgress}
        total={expensesCtrl.importTotal}
      />
      <BusyOverlay
        open={expensesCtrl.isDeleting}
        message="正在清理数据，请稍候..."
      />
      <MainShell
        spaces={session.spaces}
        currentSpaceId={session.currentSpaceId}
        spaceMemberCount={session.spaceMemberCount}
        spaceReady={session.spaceReady}
        loading={session.loading}
        loadError={session.loadError}
        onRetry={session.retryBoot}
        activeTab={nav.activeTab}
        isKeyboardOpen={nav.isKeyboardOpen}
        showTripDetail={showTripDetail}
        expenses={expensesCtrl.expenses}
        expensesLoading={expensesCtrl.expensesLoading}
        tripChoices={tripsCtrl.tripChoices}
        currentTrip={tripsCtrl.currentTrip}
        entryTripOverview={entryTripOverview}
        editing={editing}
        editingId={nav.editingId}
        listComposer={nav.listComposer}
        composeCategory={nav.composeCategory}
        composeTransactionType={nav.composeTransactionType}
        entryCopySeed={nav.entryCopySeed}
        entryCopyNonce={nav.entryCopyNonce}
        onCopySeedConsumed={() => nav.setEntryCopySeed(null)}
        selectedTrip={nav.selectedTrip}
        listedExpenses={tripsCtrl.listedExpenses}
        formRef={nav.formRef}
        onLogout={session.handleLogout}
        onSelectTrip={(name) => tripsCtrl.chooseTrip(name)}
        onCreateTrip={(name, budget) => {
          void tripsCtrl.handleCreateTrip(name, budget)
        }}
        tripBudgets={tripsCtrl.tripBudgets}
        tripCreated={tripsCtrl.tripCreated}
        onAddExpense={(draft) => expensesCtrl.addExpense(draft)}
        onCancelListForm={nav.handleCancelListForm}
        onUpdateExpense={(draft) => {
          if (!nav.editingId) return
          void expensesCtrl.updateExpenseRecord(nav.editingId, draft)
        }}
        onListAddExpense={(draft) => {
          void expensesCtrl.handleListAddExpense(draft)
        }}
        onCloseTrip={nav.closeTrip}
        onExportListed={() => {
          void expensesCtrl.handleExportExcel(tripsCtrl.listedExpenses)
        }}
        onAddToTrip={expensesCtrl.handleAddToTrip}
        onEdit={expensesCtrl.handleEdit}
        onCopyExpense={(id) => {
          const expense = expensesCtrl.expenses.find((row) => row.id === id)
          if (!expense) return
          const tripName = expense.tripName.trim()
          if (tripName) tripsCtrl.chooseTrip(tripName)
          nav.openEntryWithCopy(seedFromExpense(expense))
        }}
        onDeleteExpense={(id) => expensesCtrl.deleteExpenseRecord(id)}
        onDeleteExpenses={expensesCtrl.deleteExpenseRecords}
        onExportAll={() => {
          void expensesCtrl.handleExportExcel(expensesCtrl.expenses)
        }}
        onExportRows={(rows) => expensesCtrl.handleExportExcel(rows)}
        onExportTrip={(tripName) => {
          const rows = expensesCtrl.expenses.filter(
            (row) => row.tripName.trim() === tripName.trim(),
          )
          void expensesCtrl.handleExportExcel(rows)
        }}
        onImportFile={expensesCtrl.handleImportFile}
        onOpenTrip={nav.openTrip}
        onNavigateToTripDetail={(tripName) => {
          // 日常：统计条切到明细 Tab，直接看流水/统计
          if (currentSpaceType === 'daily') {
            nav.openDailyLedgerFromEntry()
            return
          }
          nav.openTripFromEntry(tripName)
        }}
        onTabChange={nav.handleTabChange}
        onRenameTrip={tripsCtrl.handleRenameTrip}
        onDeleteTrip={tripsCtrl.handleDeleteTrip}
        onDeleteTrips={tripsCtrl.handleDeleteTrips}
        onRefreshTrips={tripsCtrl.refreshTrips}
        onMergeExpenses={(rows) => {
          // 分页/区间结果并入全局缓存，编辑删除仍可按 id 命中
          expensesCtrl.setExpenses((current) => {
            if (rows.length === 0) return current
            const map = new Map(current.map((row) => [row.id, row]))
            for (const row of rows) map.set(row.id, row)
            return [...map.values()]
          })
        }}
      />
    </CurrentSpaceProvider>
  )
}
