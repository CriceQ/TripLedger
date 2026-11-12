/**
 * @file 主界面可视壳
 * @description 顶栏/Tab 内容区/底栏布局与滚动锁；内容渲染交给 MainShellContent。
 */
import { useEffect, useRef, useState } from 'react'
import { pb } from '@/api/pocketbase'
import { ledgerDisplayTitle } from '@/components/business/ledger/types'
import BottomNav from '@/components/layout/BottomNav'
import MainShellContent from '@/components/layout/MainShellContent'
import type { MainShellProps } from '@/components/layout/mainShellTypes'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'

/** 主界面可视壳：布局锁 + 底栏；状态与请求仍由 App 装配的 hooks 提供。 */
export function MainShell(props: MainShellProps) {
  const {
    spaces,
    currentSpaceId,
    activeTab,
    isKeyboardOpen,
    showTripDetail,
    editing: editingExpense,
    listComposer,
    selectedTrip,
    composeTransactionType = null,
    entryCopySeed = null,
    entryCopyNonce = 0,
    onTabChange,
    // 以下字段只供壳层派生标志 / 底栏，不透传 Content
    ...contentProps
  } = props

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
  const isDailyListSurface = isDailySpace && activeTab === 'list'
  const isDailyLedgerHome =
    isDailyListSurface && !editingExpense && !listComposer
  const isFootprintOverview =
    !isDailySpace &&
    activeTab === 'list' &&
    !selectedTrip &&
    !editingExpense &&
    !listComposer
  const isTripDetailView =
    activeTab === 'list' && Boolean(selectedTrip) && !editingExpense && !listComposer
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
        <MainShellContent
          {...contentProps}
          currentSpaceId={currentSpaceId}
          activeTab={activeTab}
          isKeyboardOpen={isKeyboardOpen}
          listComposer={listComposer}
          selectedTrip={selectedTrip}
          onTabChange={onTabChange}
          editingExpense={editingExpense}
          composeTransactionType={composeTransactionType}
          entryCopySeed={entryCopySeed}
          entryCopyNonce={entryCopyNonce}
          isDailySpace={isDailySpace}
          currentSpaceLabel={currentSpaceLabel}
          lockShellScroll={lockShellScroll}
          tripSelectMode={tripSelectMode}
          tripSearchOpen={tripSearchOpen}
          tripSearchQuery={tripSearchQuery}
          tripFilterQuery={tripFilterQuery}
          enterTripManageRef={enterTripManageRef}
          setTripSelectMode={setTripSelectMode}
          setTripSearchQuery={setTripSearchQuery}
          onOpenTripSearch={() => setTripSearchOpen(true)}
          onCancelTripSearch={closeTripSearch}
        />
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
