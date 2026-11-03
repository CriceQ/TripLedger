import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react'
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import {
  createExpense,
  deleteExpense as removeExpense,
  fetchExpenses,
  toExpense,
  updateExpense as saveExpense,
  type ExpenseDraft,
} from './api/expenses'
import {
  appendPendingExpense,
  buildPendingExpense,
  loadPendingExpenses,
  mergeExpensesWithPending,
  removePendingExpense,
  savePendingExpenses,
  toDraftFromPending,
} from './api/pendingExpenses'
import {
  isRequestAborted,
  needsForcedServerConfig,
  pb,
  withTimeout,
} from './api/pocketbase'
import {
  countSpaceMembersFast,
  displaySpaceLabel,
  dissolveSpace,
  ensureDefaultSpace,
  ensureUserSpaces,
  leaveSpace,
  listUserSpaces,
  loadSavedSpaceId,
  saveCurrentSpaceId,
  type SpaceInfo,
} from './api/spaces'
import { deleteTripWithExpenses, ensureTrip, ensureTrips, renameTrip } from './api/trips'
import BottomNav from './components/BottomNav'
import type { TabId } from './components/BottomNav'
import ExpenseForm from './components/ExpenseForm'
import ExpenseList from './components/ExpenseList'
import LedgerPage from './components/LedgerPage'
import Login from './components/Login'
import Settings from './components/Settings'
import Summary from './components/Summary'
import { CurrentSpaceProvider, useCurrentSpace } from './hooks/useCurrentSpace'
import { tryCancelLedgerSelect } from './hooks/ledgerSelectGate'
import { showToast, ToastHost } from './components/Toast'
import TripCovers from './components/TripCovers'
import TripPills from './components/TripPills'
import CenterModal from './components/CenterModal'
import SettlementModal from './components/SettlementModal'
import {
  downloadImportTemplate,
  exportExpensesToExcel,
  parseSpreadsheetFile,
} from './excel'
import { useEmailVerified } from './hooks/useEmailVerified'
import {
  loadCurrentTrip,
  loadSettlementEnabled,
  saveCurrentTrip,
  takeLocalTripNamesForMigration,
} from './storage'
import { CATEGORIES, type Expense } from './types'

function sortExpenses(list: Expense[]): Expense[] {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    return (a.time || '') < (b.time || '') ? 1 : -1
  })
}

export type TripOverview = {
  name: string
  count: number
  totals: { currency: string; amount: number }[]
}

function tripDisplayName(name: string) {
  return (
    name
      .replace(/(\d{4}年\d{1,2}月)$/, '')
      .replace(/\|+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || name
  )
}

function buildTripOverview(
  expenses: Expense[],
  tripName: string | null,
): TripOverview | null {
  const trip = tripName?.trim()
  if (!trip) return null
  const list = expenses.filter((expense) => expense.tripName.trim() === trip)
  const byCurrency = new Map<string, number>()
  for (const expense of list) {
    byCurrency.set(
      expense.currency,
      (byCurrency.get(expense.currency) ?? 0) + expense.amount,
    )
  }
  const totals = [...byCurrency.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => {
      if (a.currency === 'CNY') return -1
      if (b.currency === 'CNY') return 1
      return b.amount - a.amount
    })
  return {
    name: tripDisplayName(trip),
    count: list.length,
    totals,
  }
}

function CurrentSpaceHint() {
  const { currentSpaceLabel } = useCurrentSpace()
  return (
    <p className="text-[11px] font-light tracking-wide text-[#b0b8c4]">
      当前账本：{currentSpaceLabel}
    </p>
  )
}

function EntryHeader({
  trips,
  currentTrip,
  editingLabel,
  syncing,
  onSelectTrip,
  onCreateTrip,
}: {
  trips: string[]
  currentTrip: string | null
  editingLabel?: string
  syncing?: boolean
  onSelectTrip: (name: string) => void
  onCreateTrip: (name: string) => void
}) {
  return (
    <header className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <CurrentSpaceHint />
        {syncing ? (
          <p className="shrink-0 text-[10px] font-light text-[#c4c4c0]">账单同步中</p>
        ) : null}
      </div>
      <h1 className="font-sans text-xl font-extralight tracking-wide text-[#37352f]">拾旅</h1>
      {editingLabel ? (
        <p className="text-sm font-light text-[#9ca3af]">编辑 · {editingLabel}</p>
      ) : (
        <TripPills
          trips={trips}
          value={currentTrip}
          onChange={onSelectTrip}
          onCreateTrip={onCreateTrip}
        />
      )}
    </header>
  )
}

function VerifyBanner() {
  const verified = useEmailVerified()
  if (verified) return null
  return (
    <p className="rounded-lg border border-[#e8d9a8]/70 bg-[#f7f1da]/80 px-3 py-2 text-sm font-light text-[#8a7a4a]">
      邮箱未验证，功能可能受限，请前往设置验证。
    </p>
  )
}

const DETAIL_CATEGORY_VALUES = ['', ...CATEGORIES] as const

function TripDetail({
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
  const touchStartRef = useRef<{
    x: number
    y: number
    onCard: boolean
    cardOpen: boolean
  } | null>(null)

  useEffect(() => {
    setSettlementEnabled(loadSettlementEnabled())
  }, [tripName])

  const filteredList = expenses.filter(
    (expense) => !detailCategory || expense.category === detailCategory,
  )

  function switchCategory(next: string) {
    if (next === detailCategory) return
    setDetailCategory(next)
    setSwipeResetKey((key) => key + 1)
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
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
    if (!start) return

    const touch = event.changedTouches[0]
    if (!touch) return

    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y
    if (Math.abs(deltaX) <= Math.abs(deltaY) * 1.5) return
    if (Math.abs(deltaX) <= 60) return

    // Closed card owns left/right swipe for delete/reveal.
    if (start.onCard && !start.cardOpen) return
    // Open card: only allow page switch on right swipe (close + prev category).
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

  return (
    <div
      className="flex min-h-full flex-1 flex-col gap-5 px-6 pb-2"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <header
        className="sticky top-0 z-40 -mx-6 space-y-2 bg-[#fafaf8] pb-2"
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
          <div className="scrollbar-hide flex gap-4 overflow-x-auto pb-1">
            {['全部', ...CATEGORIES].map((category) => {
              const value = category === '全部' ? '' : category
              const selected = detailCategory === value
              return (
                <button
                  key={category}
                  type="button"
                  className={`relative min-h-9 shrink-0 pb-1.5 text-sm font-light whitespace-nowrap transition-colors duration-300 ease-in-out ${
                    selected ? 'text-[#4a5568]' : 'text-[#787774]'
                  }`}
                  onClick={() => switchCategory(value)}
                >
                  {category}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 bottom-0 h-px origin-center bg-[#4a5568] transition-transform duration-300 ease-in-out ${
                      selected ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </button>
              )
            })}
          </div>
        </div>
      </header>
      <div
        key={detailCategory || 'all'}
        className="detail-fade-in-up flex flex-col gap-5"
      >
        <Summary
          tripName={tripName}
          expenses={expenses}
          selectedCategory={detailCategory}
          onSelectCategory={switchCategory}
        />
        <div className="flex flex-col">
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

function BackChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
    >
      <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function SettleIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M4 7h16" strokeLinecap="round" />
      <path d="M4 12h10" strokeLinecap="round" />
      <path d="M4 17h7" strokeLinecap="round" />
      <circle cx="18" cy="15.5" r="2.5" />
    </svg>
  )
}

function ExportNavIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 4v11" strokeLinecap="round" />
      <path d="M8 11l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 20h14" strokeLinecap="round" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 4v11" strokeLinecap="round" />
      <path d="M8 11l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 20h14" strokeLinecap="round" />
    </svg>
  )
}

function UploadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 20V9" strokeLinecap="round" />
      <path d="M8 13l4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 4h14" strokeLinecap="round" />
    </svg>
  )
}

function FootprintHeader({
  spaceLabel,
  memberCount,
  onExport,
  onImportFile,
}: {
  spaceLabel: string
  memberCount: number
  onExport: () => void
  onImportFile: (file: File) => void
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importOpen, setImportOpen] = useState(false)
  const iconButton =
    'flex h-11 w-11 items-center justify-center text-[#787774] transition-colors duration-300 hover:text-[#4a5568] active:opacity-70'

  return (
    <>
      <header
        className="sticky top-0 z-40 -mx-6 space-y-2 bg-[#fafaf8] px-6 pb-2"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
      >
        <h1 className="font-sans text-2xl font-extralight tracking-wide text-[#37352f]">足迹</h1>
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-light text-[#9ca3af]">
            {spaceLabel || '账本'}
            {memberCount > 0 ? ` · ${memberCount}人` : ''}
          </p>
          <div className="flex shrink-0 items-center">
            <button className={iconButton} type="button" aria-label="导出" onClick={onExport}>
              <DownloadIcon />
            </button>
            <button
              className={iconButton}
              type="button"
              aria-label="导入"
              onClick={() => setImportOpen(true)}
            >
              <UploadIcon />
            </button>
            <input
              ref={fileInputRef}
              className="hidden"
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                setImportOpen(false)
                onImportFile(file)
              }}
            />
          </div>
        </div>
      </header>

      <CenterModal
        open={importOpen}
        title="导入账单"
        onClose={() => setImportOpen(false)}
        showFooter={false}
      >
        <div className="space-y-4 px-5 pb-5 pt-1">
          <p className="text-xs font-light leading-relaxed text-[#9ca3af]">
            支持 .xlsx 或 .csv 格式，请确保符合模板规范。
          </p>
          <button
            type="button"
            className="w-full rounded-xl border border-[#4a5568]/25 bg-transparent py-2.5 text-center text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
            onClick={() => {
              try {
                downloadImportTemplate()
                showToast('模板已下载')
              } catch (error) {
                showToast(error instanceof Error ? error.message : '模板下载失败')
              }
            }}
          >
            下载导入模板
          </button>
          <button
            type="button"
            className="w-full rounded-xl bg-gradient-to-r from-[#4a5568] to-[#3b4252] py-2.5 text-center text-sm font-light text-white transition-opacity active:opacity-80"
            onClick={() => fileInputRef.current?.click()}
          >
            选择文件并导入
          </button>
          <button
            type="button"
            className="w-full py-2 text-center text-sm font-light text-[#787774]"
            onClick={() => setImportOpen(false)}
          >
            取消
          </button>
        </div>
      </CenterModal>
    </>
  )
}

function MainApp({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [spaces, setSpaces] = useState<SpaceInfo[]>([])
  const [currentSpaceId, setCurrentSpaceId] = useState<string | null>(null)
  const [spaceMemberCount, setSpaceMemberCount] = useState(0)
  const [spaceReady, setSpaceReady] = useState(false)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [listComposer, setListComposer] = useState(false)
  const [selectedTrip, setSelectedTrip] = useState<string | null>(null)
  const [currentTrip, setCurrentTrip] = useState<string | null>(() => loadCurrentTrip())
  const [savedTrips, setSavedTrips] = useState<string[]>([])
  const [activeTab, setActiveTab] = useState<TabId>(() => {
    try {
      const saved = sessionStorage.getItem('shilv.activeTab')
      if (
        saved === 'entry' ||
        saved === 'list' ||
        saved === 'ledger' ||
        saved === 'settings'
      ) {
        return saved
      }
    } catch {
      // ignore
    }
    return 'entry'
  })
  /** Keep heavy tabs mounted after first visit to avoid refetch / remount jank. */
  const [ledgerMounted, setLedgerMounted] = useState(() => activeTab === 'ledger')
  const [settingsMounted, setSettingsMounted] = useState(() => activeTab === 'settings')
  const [expensesLoading, setExpensesLoading] = useState(false)
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)
  const selectedTripRef = useRef(selectedTrip)
  const activeTabRef = useRef(activeTab)
  const editingIdRef = useRef(editingId)
  const listComposerRef = useRef(listComposer)
  const lastBackTimeRef = useRef(0)
  const syncingPendingRef = useRef(false)
  selectedTripRef.current = selectedTrip
  activeTabRef.current = activeTab
  editingIdRef.current = editingId
  listComposerRef.current = listComposer

  type NavState = {
    shilv?: 'root' | 'tab' | 'detail' | 'guard'
    tab?: TabId
    trip?: string
  }

  function readNavState(): NavState | null {
    return (window.history.state as NavState | null) ?? null
  }

  function pushGuard() {
    window.history.pushState({ shilv: 'guard' } satisfies NavState, '')
  }

  function resetToRootHistory() {
    window.history.replaceState({ shilv: 'root' } satisfies NavState, '')
    pushGuard()
  }

  /** Unified back: footprint form → trip detail → trip list → entry → double confirm exit. */
  function handleAppBack() {
    // Ledger multi-select: back only exits selection, never leaves the tab.
    if (tryCancelLedgerSelect()) {
      pushGuard()
      return
    }

    // Editing / composing inside 足迹: back to the trip detail card.
    if (editingIdRef.current || listComposerRef.current) {
      setEditingId(null)
      setListComposer(false)
      setActiveTab('list')
      window.scrollTo({ top: 0 })
      return
    }

    if (selectedTripRef.current) {
      setSelectedTrip(null)
      if (readNavState()?.shilv === 'detail') {
        window.history.replaceState({ shilv: 'tab', tab: 'list' } satisfies NavState, '')
      }
      pushGuard()
      window.scrollTo({ top: 0 })
      return
    }

    if (activeTabRef.current !== 'entry') {
      setActiveTab('entry')
      setEditingId(null)
      resetToRootHistory()
      window.scrollTo({ top: 0 })
      return
    }

    const now = Date.now()
    if (now - lastBackTimeRef.current < 2000) {
      if (Capacitor.isNativePlatform()) {
        void CapApp.exitApp()
      } else {
        window.history.back()
      }
      return
    }

    lastBackTimeRef.current = now
    showToast('再按一次退出拾旅')
    pushGuard()
  }

  useEffect(() => {
    if (!readNavState()?.shilv) {
      window.history.replaceState({ shilv: 'root' } satisfies NavState, '')
    }
    if (readNavState()?.shilv !== 'guard') {
      pushGuard()
    }
  }, [])

  useEffect(() => {
    // Capacitor intercepts hardware/gesture back before the WebView exits.
    if (Capacitor.isNativePlatform()) {
      let removed = false
      let handle: { remove: () => Promise<void> } | undefined
      void CapApp.addListener('backButton', () => {
        handleAppBack()
      }).then((listener) => {
        if (removed) {
          void listener.remove()
          return
        }
        handle = listener
      })
      return () => {
        removed = true
        void handle?.remove()
      }
    }

    function handlePopState() {
      handleAppBack()
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    const viewport = window.visualViewport

    function syncKeyboard() {
      const height = window.visualViewport?.height ?? window.innerHeight
      const shrunk = height < window.innerHeight * 0.85
      const active = document.activeElement
      const typing =
        active instanceof HTMLElement &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.isContentEditable)
      setIsKeyboardOpen(shrunk || (typing && height < window.innerHeight * 0.95))
    }

    function onFocusIn() {
      window.setTimeout(syncKeyboard, 50)
    }

    syncKeyboard()
    viewport?.addEventListener('resize', syncKeyboard)
    window.addEventListener('focusin', onFocusIn)
    window.addEventListener('focusout', onFocusIn)
    return () => {
      viewport?.removeEventListener('resize', syncKeyboard)
      window.removeEventListener('focusin', onFocusIn)
      window.removeEventListener('focusout', onFocusIn)
    }
  }, [])

  const [bootNonce, setBootNonce] = useState(0)

  useEffect(() => {
    const userId = String(pb.authStore.record?.id ?? '')
    const email = String(pb.authStore.record?.email ?? '')
    let cancelled = false

    async function bootSpaces() {
      if (!userId) {
        setLoadError('未登录')
        setSpaceReady(false)
        setLoading(false)
        return
      }
      setLoading(true)
      setLoadError('')
      setSpaceReady(false)
      try {
        const displayName = String(pb.authStore.record?.name ?? '').trim()
        const list = await withTimeout(
          ensureUserSpaces(userId, displayName || email.split('@')[0] || '我'),
          12000,
          '账本初始化超时',
        )
        if (cancelled) return
        setSpaces(list)
        const saved = loadSavedSpaceId()
        const initial =
          list.find((item) => item.id === saved)?.id ?? list[0]?.id ?? null
        setCurrentSpaceId(initial)
        saveCurrentSpaceId(initial)
        if (!initial) {
          setSpaceReady(false)
          setLoadError('暂无账本，请重试或重新登录')
          setLoading(false)
          return
        }
        setSpaceReady(true)
        // Unlock UI as soon as ledgers are ready; expenses load in background.
        setLoading(false)
      } catch (error) {
        if (cancelled) return
        const message = isRequestAborted(error)
          ? '同步被中断，请重试'
          : error instanceof Error
            ? error.message
            : '群组初始化失败'
        if (/登录已失效|重新登录|valid record authorization|unauthorized|401/i.test(message)) {
          onSessionExpired()
          return
        }
        setSpaceReady(false)
        setLoadError(message)
        setLoading(false)
      }
    }

    void bootSpaces()
    return () => {
      cancelled = true
    }
  }, [bootNonce, onSessionExpired])

  useEffect(() => {
    try {
      sessionStorage.setItem('shilv.activeTab', activeTab)
    } catch {
      // ignore
    }
    if (activeTab === 'ledger') setLedgerMounted(true)
    if (activeTab === 'settings') setSettingsMounted(true)
  }, [activeTab])

  useEffect(() => {
    if (!currentSpaceId) {
      setSpaceMemberCount(0)
      return
    }
    let cancelled = false
    void countSpaceMembersFast(currentSpaceId)
      .then((count) => {
        if (!cancelled) setSpaceMemberCount(count)
      })
      .catch(() => {
        if (!cancelled) setSpaceMemberCount(0)
      })
    return () => {
      cancelled = true
    }
  }, [currentSpaceId])

  useEffect(() => {
    if (!currentSpaceId || !spaceReady) return

    const spaceId = currentSpaceId
    let cancelled = false
    let unsubExpenses: (() => void) | undefined
    let unsubTrips: (() => void) | undefined

    async function load() {
      // Soft load — do not flip the whole page back to「同步中」
      setExpensesLoading(true)
      setLoadError('')
      try {
        const localTrips = takeLocalTripNamesForMigration()
        const list = await withTimeout(
          fetchExpenses(spaceId),
          15000,
          '账单同步超时',
        )
        if (cancelled) return
        setExpenses(sortExpenses(mergeExpensesWithPending(list, spaceId)))
        setSelectedTrip(null)
        if (readNavState()?.shilv === 'detail') {
          window.history.replaceState({ shilv: 'tab', tab: 'list' } satisfies NavState, '')
        }
        setExpensesLoading(false)
        setLoading(false)

        const expenseTrips = list
          .map((expense) => expense.tripName.trim())
          .filter(Boolean)
        const seed = [...new Set([...localTrips, ...expenseTrips])]
        if (seed.length === 0) {
          setSavedTrips([])
        } else {
          try {
            const trips = await ensureTrips(seed)
            if (!cancelled) setSavedTrips(trips)
          } catch {
            if (!cancelled) setSavedTrips(seed)
          }
        }

        // Realtime after first paint — avoid competing with the initial fetch on WebView.
        void pb
          .collection('expenses')
          .subscribe(
            '*',
            (event) => {
              const recordSpace = String(event.record.space ?? '')
              if (recordSpace && recordSpace !== spaceId) return
              setExpenses((current) => {
                if (event.action === 'create') {
                  const created = toExpense(event.record)
                  const selfId = String(pb.authStore.record?.id ?? '')
                  const withName =
                    !created.createdByName && created.createdById === selfId
                      ? {
                          ...created,
                          createdByName: String(pb.authStore.record?.name ?? '').trim(),
                        }
                      : created
                  const next = current.some((item) => item.id === withName.id)
                    ? current
                    : [...current, withName]
                  return sortExpenses(next)
                }
                if (event.action === 'update') {
                  const updated = toExpense(event.record)
                  return sortExpenses(
                    current.map((item) => {
                      if (item.id !== updated.id) return item
                      return {
                        ...updated,
                        createdByName: updated.createdByName || item.createdByName,
                        createdById: updated.createdById || item.createdById,
                      }
                    }),
                  )
                }
                if (event.action === 'delete') {
                  return current.filter((item) => item.id !== event.record.id)
                }
                return current
              })
            },
            { filter: `space = "${spaceId}"` },
          )
          .then((fn) => {
            if (cancelled) fn()
            else unsubExpenses = fn
          })
          .catch(() => {})

        void pb
          .collection('trips')
          .subscribe('*', (event) => {
            const name = String(event.record.name ?? '').trim()
            if (!name) return
            setSavedTrips((current) => {
              if (event.action === 'delete') {
                return current.filter((item) => item !== name)
              }
              if (current.includes(name)) return current
              return [...current, name].sort((a, b) => a.localeCompare(b, 'zh'))
            })
          })
          .then((fn) => {
            if (cancelled) fn()
            else unsubTrips = fn
          })
          .catch(() => {})
      } catch (error) {
        if (cancelled) return
        const message = isRequestAborted(error)
          ? '同步被中断，请重试'
          : error instanceof Error
            ? error.message
            : '加载失败'
        if (/登录已失效|重新登录|valid record authorization|unauthorized|401/i.test(message)) {
          onSessionExpired()
          return
        }
        setLoadError(message)
        setExpensesLoading(false)
        setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
      unsubExpenses?.()
      unsubTrips?.()
    }
  }, [currentSpaceId, spaceReady, bootNonce, onSessionExpired])

  const tripChoices = useMemo(() => {
    const dates = new Map<string, string[]>()
    for (const expense of expenses) {
      const name = expense.tripName.trim()
      if (!name) continue
      const list = dates.get(name) ?? []
      list.push(expense.date)
      dates.set(name, list)
    }
    for (const name of savedTrips) {
      if (!dates.has(name)) dates.set(name, [])
    }
    function latestOf(name: string) {
      return (dates.get(name) ?? []).reduce((latest, date) => (date > latest ? date : latest), '')
    }
    return [...dates.keys()]
      .sort(
        (a, b) =>
          (latestOf(b) || '9999-99-99').localeCompare(latestOf(a) || '9999-99-99') ||
          a.localeCompare(b, 'zh'),
      )
      .map((name) => ({ name, dates: dates.get(name) ?? [] }))
  }, [expenses, savedTrips])

  const listedExpenses = useMemo(() => {
    if (!selectedTrip) return []
    return expenses.filter((expense) => expense.tripName.trim() === selectedTrip)
  }, [expenses, selectedTrip])

  const chooseSpace = useCallback((id: string) => {
    setCurrentSpaceId(id)
    saveCurrentSpaceId(id)
  }, [])

  const switchSpace = useCallback(
    (id: string) => {
      const next = id.trim()
      if (!next || next === currentSpaceId) return
      // Only switch id; expenses/trips reload via currentSpaceId effect (avoid duplicate PB calls).
      chooseSpace(next)
    },
    [chooseSpace, currentSpaceId],
  )

  function chooseTrip(name: string | null) {
    const next = name?.trim() || null
    setCurrentTrip(next)
    saveCurrentTrip(next)
  }

  async function handleCreateTrip(name: string) {
    try {
      const saved = await ensureTrip(name)
      if (!saved) return
      setSavedTrips((current) =>
        current.includes(saved) ? current : [saved, ...current.filter((item) => item !== saved)],
      )
    } catch (error) {
      showToast(error instanceof Error ? error.message : '创建行程失败')
    }
  }

  async function handleRenameTrip(oldName: string, newName: string) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      throw new Error('请先选择群组')
    }
    const next = await renameTrip(oldName, newName, currentSpaceId)
    setSavedTrips((current) => {
      const without = current.filter((item) => item !== oldName && item !== next)
      return [next, ...without]
    })
    setExpenses((current) =>
      current.map((expense) =>
        expense.tripName.trim() === oldName ? { ...expense, tripName: next } : expense,
      ),
    )
    if (currentTrip === oldName) chooseTrip(next)
    if (selectedTrip === oldName) setSelectedTrip(next)
  }

  async function handleDeleteTrip(name: string) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      throw new Error('请先选择群组')
    }
    await deleteTripWithExpenses(name, currentSpaceId)
    setSavedTrips((current) => current.filter((item) => item !== name))
    setExpenses((current) => current.filter((expense) => expense.tripName.trim() !== name))
    if (currentTrip === name) chooseTrip(null)
    if (selectedTrip === name) {
      setSelectedTrip(null)
      if (readNavState()?.shilv === 'detail') {
        window.history.replaceState({ shilv: 'tab', tab: 'list' } satisfies NavState, '')
        pushGuard()
      }
    }
  }

  function stashExpenseLocally(draft: ExpenseDraft, spaceId: string): boolean {
    const selfId = String(pb.authStore.record?.id ?? '')
    const selfName =
      String(pb.authStore.record?.name ?? '').trim() || '我'
    const pending = buildPendingExpense(draft, spaceId, {
      id: selfId,
      name: selfName,
    })
    appendPendingExpense(pending)
    setExpenses((current) =>
      sortExpenses([
        pending,
        ...current.filter((item) => item.id !== pending.id),
      ]),
    )
    if (draft.tripName.trim()) {
      setSavedTrips((current) => {
        const name = draft.tripName.trim()
        return current.includes(name) ? current : [name, ...current]
      })
    }
    showToast('当前无网络，已暂存至本地')
    return true
  }

  async function addExpense(draft: ExpenseDraft): Promise<boolean> {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      return false
    }
    const spaceId = currentSpaceId

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return stashExpenseLocally(draft, spaceId)
    }

    try {
      if (draft.tripName.trim()) {
        await withTimeout(ensureTrip(draft.tripName), 8000, '创建行程超时')
      }
      const created = await withTimeout(
        createExpense(draft, spaceId),
        12000,
        '保存超时',
      )
      setExpenses((current) =>
        sortExpenses([...current.filter((item) => item.id !== created.id), created]),
      )
      showToast('添加成功')
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error ?? '')
      if (/登录已失效|重新登录|valid record authorization|unauthorized|401/i.test(message)) {
        onSessionExpired()
        return false
      }
      // Offline / timeout / weak network → keep the entry locally.
      return stashExpenseLocally(draft, spaceId)
    }
  }

  async function syncPendingExpenses() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    if (!pb.authStore.isValid) return
    if (syncingPendingRef.current) return

    const pending = loadPendingExpenses()
    if (pending.length === 0) return

    syncingPendingRef.current = true
    try {
      const remaining: typeof pending = []
      let uploaded = 0
      for (const item of pending) {
        try {
          if (item.tripName.trim()) {
            await withTimeout(ensureTrip(item.tripName), 8000, '创建行程超时')
          }
          await withTimeout(
            createExpense(toDraftFromPending(item), item.spaceId),
            12000,
            '同步超时',
          )
          removePendingExpense(item.id)
          uploaded += 1
        } catch {
          remaining.push(item)
        }
      }

      savePendingExpenses(remaining)
      if (uploaded === 0) return

      if (currentSpaceId) {
        try {
          const list = await withTimeout(
            fetchExpenses(currentSpaceId),
            15000,
            '账单同步超时',
          )
          setExpenses(sortExpenses(mergeExpensesWithPending(list, currentSpaceId)))
        } catch {
          setExpenses((current) =>
            sortExpenses(
              mergeExpensesWithPending(
                current.filter((item) => !item.isPending),
                currentSpaceId,
              ),
            ),
          )
        }
      }

      if (remaining.length === 0) {
        showToast('离线账单已同步')
      } else {
        showToast(`已同步 ${uploaded} 笔，剩余 ${remaining.length} 笔待重试`)
      }
    } finally {
      syncingPendingRef.current = false
    }
  }

  useEffect(() => {
    function handleOnline() {
      void syncPendingExpenses()
    }
    window.addEventListener('online', handleOnline)
    if (spaceReady && navigator.onLine && loadPendingExpenses().length > 0) {
      void syncPendingExpenses()
    }
    return () => window.removeEventListener('online', handleOnline)
  }, [spaceReady, currentSpaceId])

  async function updateExpenseRecord(id: string, draft: ExpenseDraft) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      return
    }
    if (id.startsWith('local_')) {
      const existing = loadPendingExpenses().find((item) => item.id === id)
      if (!existing) {
        showToast('本地暂存已失效')
        return
      }
      const next = {
        ...existing,
        ...draft,
        id: existing.id,
        spaceId: existing.spaceId,
        isPending: true as const,
        createdById: existing.createdById,
        createdByName: existing.createdByName,
        created: existing.created,
      }
      savePendingExpenses(
        loadPendingExpenses().map((item) => (item.id === id ? next : item)),
      )
      setExpenses((current) =>
        sortExpenses(current.map((expense) => (expense.id === id ? next : expense))),
      )
      setEditingId(null)
      setListComposer(false)
      const trip = next.tripName.trim()
      if (trip) setSelectedTrip(trip)
      setActiveTab('list')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      showToast('已更新本地暂存')
      return
    }
    try {
      const updated = await saveExpense(id, draft, currentSpaceId)
      setExpenses((current) =>
        sortExpenses(current.map((expense) => (expense.id === id ? updated : expense))),
      )
      setEditingId(null)
      setListComposer(false)
      const trip = updated.tripName.trim()
      if (trip) setSelectedTrip(trip)
      setActiveTab('list')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      showToast('已保存修改')
    } catch (error) {
      showToast(error instanceof Error ? error.message : '更新失败')
    }
  }

  async function deleteExpenseRecord(id: string) {
    if (id.startsWith('local_')) {
      removePendingExpense(id)
      setExpenses((current) => current.filter((expense) => expense.id !== id))
      if (editingId === id) setEditingId(null)
      return
    }
    try {
      await removeExpense(id)
      setExpenses((current) => current.filter((expense) => expense.id !== id))
      if (editingId === id) setEditingId(null)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '删除失败')
    }
  }

  function handleEdit(id: string) {
    const expense = expenses.find((item) => item.id === id)
    if (expense?.tripName.trim()) {
      setSelectedTrip(expense.tripName.trim())
    }
    setListComposer(false)
    setEditingId(id)
    setActiveTab('list')
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function handleAddToTrip() {
    if (!selectedTrip) return
    setEditingId(null)
    chooseTrip(selectedTrip)
    setListComposer(true)
    setActiveTab('list')
    window.scrollTo({ top: 0 })
  }

  function handleCancelListForm() {
    setEditingId(null)
    setListComposer(false)
    setActiveTab('list')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleListAddExpense(draft: ExpenseDraft) {
    const ok = await addExpense(draft)
    if (!ok) return
    setListComposer(false)
    setActiveTab('list')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleExportExcel(list: Expense[]) {
    try {
      await exportExpensesToExcel(list)
      showToast('导出完成')
    } catch (error) {
      const message = error instanceof Error ? error.message : '导出失败'
      if (/cancel|abort|canceled|cancelled/i.test(message)) return
      showToast(message)
    }
  }

  function handleImportFile(file: File) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      return
    }
    const spaceId = currentSpaceId
    void (async () => {
      try {
        const { drafts, skipped } = await parseSpreadsheetFile(file)
        if (drafts.length === 0) {
          showToast(
            skipped > 0
              ? `成功导入 0 笔，跳过 ${skipped} 笔无效数据`
              : '未解析到有效数据',
          )
          return
        }

        const tripNames = [
          ...new Set(drafts.map((draft) => draft.tripName.trim()).filter(Boolean)),
        ]
        const ensured = await ensureTrips(tripNames)
        setSavedTrips((current) => {
          const merged = new Set([...current, ...ensured, ...tripNames])
          return [...merged]
        })

        const created = await Promise.all(
          drafts.map((draft) => createExpense(draft, spaceId)),
        )
        setExpenses((prev) => sortExpenses([...prev, ...created]))
        showToast(`成功导入 ${created.length} 笔，跳过 ${skipped} 笔无效数据`)
      } catch (error) {
        showToast(error instanceof Error ? error.message : '导入失败')
      }
    })()
  }

  function handleTabChange(tab: TabId) {
    if (tab !== 'list') {
      setEditingId(null)
      setListComposer(false)
    }

    if (selectedTrip && tab !== 'list') {
      setSelectedTrip(null)
      if (readNavState()?.shilv === 'detail') {
        window.history.replaceState(
          tab === 'entry' ? { shilv: 'root' } : { shilv: 'tab', tab },
          '',
        )
      }
    }

    const prev = activeTab
    setActiveTab(tab)

    if (tab === 'entry') {
      if (readNavState()?.shilv === 'tab' || readNavState()?.shilv === 'guard') {
        window.history.replaceState({ shilv: 'root' } satisfies NavState, '')
      }
      pushGuard()
    } else if (prev === 'entry') {
      window.history.pushState({ shilv: 'tab', tab } satisfies NavState, '')
    } else if (readNavState()?.shilv !== 'detail') {
      window.history.replaceState({ shilv: 'tab', tab } satisfies NavState, '')
    }

    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function openTrip(tripName: string) {
    setEditingId(null)
    setListComposer(false)
    setSelectedTrip(tripName)
    window.history.pushState({ shilv: 'detail', trip: tripName } satisfies NavState, '')
    window.scrollTo({ top: 0 })
  }

  function closeTrip() {
    setEditingId(null)
    setListComposer(false)
    setSelectedTrip(null)
    if (readNavState()?.shilv === 'detail') {
      window.history.replaceState({ shilv: 'tab', tab: 'list' } satisfies NavState, '')
      pushGuard()
    }
    window.scrollTo({ top: 0 })
  }

  function handleLogout() {
    void pb.collection('expenses').unsubscribe('*')
    void pb.collection('trips').unsubscribe('*')
    pb.authStore.clear()
  }

  async function refreshUserData(preferredSpaceId?: string | null) {
    const userId = String(pb.authStore.record?.id ?? '')
    if (!userId) throw new Error('未登录')

    // Skip reclaim on normal refresh — it scans all spaces and slows boot/sync.
    const list = await listUserSpaces(userId)
    setSpaces(list)

    const preferred = preferredSpaceId?.trim() || ''
    const nextSpaceId =
      (preferred && list.find((item) => item.id === preferred)?.id) ||
      (currentSpaceId && list.find((item) => item.id === currentSpaceId)?.id) ||
      list[0]?.id ||
      null

    if (!nextSpaceId) {
      setCurrentSpaceId(null)
      saveCurrentSpaceId(null)
      setSpaceMemberCount(0)
      setExpenses([])
      return
    }

    if (nextSpaceId !== currentSpaceId) {
      chooseSpace(nextSpaceId)
    }

    const [memberCount, expenseList] = await Promise.all([
      countSpaceMembersFast(nextSpaceId),
      fetchExpenses(nextSpaceId),
    ])
    setSpaceMemberCount(memberCount)
    setExpenses(sortExpenses(expenseList))

    const expenseTrips = expenseList.map((expense) => expense.tripName.trim()).filter(Boolean)
    if (expenseTrips.length > 0) {
      try {
        setSavedTrips(await ensureTrips(expenseTrips))
      } catch {
        setSavedTrips([...new Set(expenseTrips)])
      }
    }
  }

  const handleSpaceJoined = useCallback(
    async (space: SpaceInfo) => {
      try {
        await refreshUserData(space.id)
      } catch {
        setSpaces((current) => {
          const next = current.some((item) => item.id === space.id)
            ? current.map((item) => (item.id === space.id ? { ...item, ...space } : item))
            : [...current, space]
          return next
        })
        chooseSpace(space.id)
      }
    },
    [chooseSpace],
  )

  const afterSpaceRemoved = useCallback(
    async (removedSpaceId: string) => {
      const userId = String(pb.authStore.record?.id ?? '')
      if (!userId) throw new Error('未登录')

      // Do NOT call ensureUserSpaces / reclaim — that would re-join the ledger just left.
      let list = (await listUserSpaces(userId)).filter((item) => item.id !== removedSpaceId)
      if (list.length === 0) {
        const created = await ensureDefaultSpace(userId)
        list = [created]
      }

      setSpaces(list)
      const nextId = list[0]?.id || null
      if (!nextId) {
        setCurrentSpaceId(null)
        saveCurrentSpaceId(null)
        setSpaceMemberCount(0)
        setExpenses([])
        return
      }
      chooseSpace(nextId)
      const [memberCount, expenseList] = await Promise.all([
        countSpaceMembersFast(nextId),
        fetchExpenses(nextId),
      ])
      setSpaceMemberCount(memberCount)
      setExpenses(sortExpenses(expenseList))
    },
    [chooseSpace],
  )

  const handleLeaveSpace = useCallback(
    async (space: SpaceInfo) => {
      const userId = String(pb.authStore.record?.id ?? '')
      if (!userId) throw new Error('未登录')
      await leaveSpace(space, userId)
      await afterSpaceRemoved(space.id)
    },
    [afterSpaceRemoved],
  )

  const handleDissolveSpace = useCallback(
    async (space: SpaceInfo) => {
      const userId = String(pb.authStore.record?.id ?? '')
      if (!userId) throw new Error('未登录')
      await dissolveSpace(space, userId)
      await afterSpaceRemoved(space.id)
    },
    [afterSpaceRemoved],
  )

  const refreshSpaces = useCallback(
    async (preferredSpaceId?: string | null) => {
      await refreshUserData(preferredSpaceId)
    },
    // refreshUserData closes over latest space state each render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentSpaceId],
  )

  const editing = editingId
    ? expenses.find((expense) => expense.id === editingId)
    : undefined

  const entryTripOverview = useMemo(
    () => buildTripOverview(expenses, currentTrip),
    [expenses, currentTrip],
  )

  const showTripDetail =
    activeTab === 'list' && Boolean(selectedTrip) && !editing && !listComposer

  return (
    <CurrentSpaceProvider
      spaces={spaces}
      currentSpaceId={currentSpaceId}
      chooseSpace={chooseSpace}
      switchSpace={switchSpace}
      onSpaceJoined={handleSpaceJoined}
      onLeaveSpace={handleLeaveSpace}
      onDissolveSpace={handleDissolveSpace}
      refreshSpaces={refreshSpaces}
    >
    <div className="mx-auto flex h-[100dvh] max-w-lg flex-col overflow-hidden bg-[#f5f5f4] text-[#37352f]">
      <div
        className={`min-h-0 flex-1 overflow-x-hidden ${
          activeTab === 'entry' || activeTab === 'ledger'
            ? 'flex flex-col overflow-hidden'
            : 'overflow-y-auto overscroll-y-contain'
        } ${showTripDetail ? 'paper-ledger px-0' : 'px-6'} ${
          activeTab === 'entry'
            ? isKeyboardOpen
              ? 'pb-2'
              : 'pb-[calc(4rem+max(env(safe-area-inset-bottom),var(--sab,0px)))]'
            : isKeyboardOpen
              ? 'pb-6'
              : 'pb-[calc(7rem+max(env(safe-area-inset-bottom),var(--sab,0px)))]'
        }`}
      >
        {settingsMounted ? (
          <div
            className={
              activeTab === 'settings' ? 'contents' : 'hidden'
            }
            aria-hidden={activeTab !== 'settings'}
          >
            <Settings onLogout={handleLogout} />
          </div>
        ) : null}
        {ledgerMounted ? (
          <div
            className={
              activeTab === 'ledger' ? 'flex h-full min-h-0 flex-col' : 'hidden'
            }
            aria-hidden={activeTab !== 'ledger'}
          >
            <LedgerPage />
          </div>
        ) : null}
        {activeTab === 'settings' || activeTab === 'ledger' ? null : loadError ? (
          <div
            className="space-y-4 pt-20 text-center"
            style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 5rem)' }}
          >
            <p className="text-sm font-light text-[#787774]">加载失败：{loadError}</p>
            <button
              type="button"
              className="text-sm font-light text-[#4a5568] underline-offset-2 active:opacity-70"
              onClick={() => {
                setLoadError('')
                setLoading(true)
                setBootNonce((n) => n + 1)
              }}
            >
              点击重试
            </button>
          </div>
        ) : !spaceReady || (loading && !currentSpaceId) ? (
          <div
            className="space-y-4 text-center"
            style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 5rem)' }}
          >
            <p className="text-sm font-light text-[#787774]">同步中…</p>
            <button
              type="button"
              className="text-sm font-light text-[#4a5568] underline-offset-2 active:opacity-70"
              onClick={() => {
                setLoadError('')
                setLoading(true)
                setBootNonce((n) => n + 1)
              }}
            >
              点击重试
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'entry' && (
              <div
                className="flex min-h-0 flex-1 flex-col overflow-hidden"
                style={{ paddingTop: 'var(--sat, 1.75rem)' }}
              >
                <div className="shrink-0 space-y-2">
                  <EntryHeader
                    trips={tripChoices.map((trip) => trip.name)}
                    currentTrip={currentTrip}
                    syncing={expensesLoading}
                    onSelectTrip={(name) => chooseTrip(name)}
                    onCreateTrip={(name) => {
                      void handleCreateTrip(name)
                    }}
                  />
                  <VerifyBanner />
                </div>
                <ExpenseForm
                  key="entry-new"
                  fillHeight
                  trips={tripChoices}
                  currentTrip={currentTrip}
                  tripOverview={entryTripOverview}
                  onSubmit={(draft) => {
                    void addExpense(draft)
                  }}
                />
              </div>
            )}
            {activeTab === 'list' && (
              <div
                key={editingId ?? (listComposer ? 'compose' : selectedTrip ?? 'overview')}
                className={
                  selectedTrip && !editing && !listComposer
                    ? 'trip-view flex min-h-full flex-col'
                    : 'trip-view space-y-6'
                }
              >
                {editing || listComposer ? (
                  <div
                    className="space-y-6"
                    style={{ paddingTop: 'var(--sat, 1.75rem)' }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        className="min-h-9 text-sm font-light text-[#787774]"
                        onClick={handleCancelListForm}
                      >
                        &lt; 返回
                      </button>
                      <h2 className="text-base font-light text-[#4a5568]">
                        {editing ? '编辑账单' : '记一笔'}
                      </h2>
                      <span className="w-10" aria-hidden="true" />
                    </div>
                    <div ref={formRef}>
                      <ExpenseForm
                        key={editingId ?? `compose-${selectedTrip ?? 'new'}`}
                        initial={editing}
                        trips={tripChoices}
                        currentTrip={selectedTrip ?? currentTrip}
                        onSubmit={
                          editingId
                            ? (draft) => {
                                void updateExpenseRecord(editingId, draft)
                              }
                            : (draft) => {
                                void handleListAddExpense(draft)
                              }
                        }
                      />
                    </div>
                  </div>
                ) : selectedTrip ? (
                  <TripDetail
                    tripName={selectedTrip}
                    expenses={listedExpenses}
                    onBack={closeTrip}
                    onExport={() => {
                      void handleExportExcel(listedExpenses)
                    }}
                    onAdd={handleAddToTrip}
                    onEdit={handleEdit}
                    onDelete={(id) => {
                      void deleteExpenseRecord(id)
                    }}
                  />
                ) : (
                  <>
                    <FootprintHeader
                      spaceLabel={displaySpaceLabel(
                        spaces.find((item) => item.id === currentSpaceId)?.name ?? '',
                        String(pb.authStore.record?.name ?? '').trim() || '我',
                      )}
                      memberCount={spaceMemberCount}
                      onExport={() => {
                        void handleExportExcel(expenses)
                      }}
                      onImportFile={handleImportFile}
                    />
                    <VerifyBanner />
                    <TripCovers
                      trips={tripChoices}
                      expenses={expenses}
                      onSelect={openTrip}
                      onGoEntry={() => handleTabChange('entry')}
                      onRenameTrip={handleRenameTrip}
                      onDeleteTrip={handleDeleteTrip}
                    />
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <BottomNav
        activeTab={activeTab}
        onChange={handleTabChange}
        hidden={isKeyboardOpen}
      />
    </div>
    </CurrentSpaceProvider>
  )
}

function App() {
  const [authReady, setAuthReady] = useState(false)
  const [authed, setAuthed] = useState(false)
  const [sessionExpiredOpen, setSessionExpiredOpen] = useState(false)

  const handleSessionExpired = useCallback(() => {
    pb.authStore.clear()
    setAuthed(false)
    setSessionExpiredOpen(true)
  }, [])

  const dismissSessionExpired = useCallback(() => {
    setSessionExpiredOpen(false)
  }, [])

  useEffect(() => {
    let cancelled = false

    async function hydrateAuth() {
      // Open-source builds must configure their own PocketBase before any session.
      if (needsForcedServerConfig()) {
        pb.authStore.clear()
        if (!cancelled) {
          setAuthed(false)
          setAuthReady(true)
        }
        return
      }

      // JWT may still look valid locally after server-side invalidation.
      const hadSession = pb.authStore.isValid && Boolean(pb.authStore.record?.id)
      if (pb.authStore.isValid) {
        try {
          await pb.collection('users').authRefresh()
        } catch {
          pb.authStore.clear()
          if (!cancelled && hadSession) {
            setSessionExpiredOpen(true)
          }
        }
      }
      if (pb.authStore.isValid && !pb.authStore.record?.verified) {
        pb.authStore.clear()
      }
      if (!cancelled) {
        setAuthed(pb.authStore.isValid && Boolean(pb.authStore.record?.verified))
        setAuthReady(true)
      }
    }

    void hydrateAuth()

    const unsub = pb.authStore.onChange(() => {
      const ok = pb.authStore.isValid && Boolean(pb.authStore.record?.verified)
      if (pb.authStore.isValid && !pb.authStore.record?.verified) {
        pb.authStore.clear()
      }
      setAuthed(ok)
    })

    return () => {
      cancelled = true
      unsub()
    }
  }, [])

  return (
    <>
      <ToastHost />
      {!authReady ? (
        <div className="mx-auto flex h-[100dvh] max-w-lg items-center justify-center bg-[#f5f5f4] text-sm font-light text-[#9b9a97]">
          加载中…
        </div>
      ) : authed ? (
        <MainApp onSessionExpired={handleSessionExpired} />
      ) : (
        <Login onAuthed={() => setAuthed(true)} />
      )}

      <CenterModal
        open={sessionExpiredOpen}
        title="登录已失效"
        onClose={dismissSessionExpired}
        showFooter={false}
      >
        <div className="space-y-5 px-5 pb-5 pt-2 text-center">
          <p className="text-sm font-light leading-relaxed text-[#9ca3af]">
            登录状态已过期，请重新登录后再继续
          </p>
          <button
            type="button"
            className="min-h-11 w-full rounded-xl border border-[#d4d4cf]/80 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
            onClick={dismissSessionExpired}
          >
            去登录
          </button>
        </div>
      </CenterModal>
    </>
  )
}

export default App
