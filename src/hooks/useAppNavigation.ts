// size-exempt: Tab/二级页/返回栈与 URL 状态机一体，强相关不可拆
import { useEffect, useRef, useState } from 'react'
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import type { TabId } from '@/components/layout/BottomNav'
import { tryCancelSelectMode } from '@/hooks/selectModeGate'
import { tryDismissTopModal } from '@/hooks/modalDismissGate'
import { tryCancelScanOverlay } from '@/hooks/scanOverlayGate'
import { showToast } from '@/components/ui/Toast'
import type { ExpenseCopySeed } from '@/components/business/expense/expenseCopySeed'
import type { Category, TransactionType } from '@/types'

/**
 * history.state 的形状。root 是记一笔首页，tab 是从首页推进去的页，detail 是行程详情，guard 用来接住系统返回。
 * fromTab：跨 Tab 打开详情时的来源（如从记账点进），返回时回到该 Tab。
 */
export type NavState = {
  shilv?: 'root' | 'tab' | 'detail' | 'guard'
  tab?: TabId
  trip?: string
  fromTab?: TabId
}

/**
 * Tab、行程详情、足迹编辑态、历史栈与物理返回键拦截。
 * handleAppBack 优先级：扫码 > 弹窗/页头搜索 > 多选 > 编辑 > Tab 回退 > 再按退出。
 */
export function useAppNavigation() {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [listComposer, setListComposer] = useState(false)
  /** 从行程明细「记一笔」带入的默认分类；关表单时清空 */
  const [composeCategory, setComposeCategory] = useState<Category | null>(null)
  /** 日常账本「+ 支出 / + 收入」预选；关表单时清空 */
  const [composeTransactionType, setComposeTransactionType] =
    useState<TransactionType | null>(null)
  const [selectedTrip, setSelectedTrip] = useState<string | null>(null)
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
      // 隐私模式或存储被禁用时 sessionStorage 会抛错。忽略后用默认「记一笔」，不要让读存储失败挡住启动。
    }
    return 'entry'
  })
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false)
  /** 从记账统计条打开详情时记 'entry'；足迹内打开则为 null。 */
  const [detailReturnTab, setDetailReturnTab] = useState<TabId | null>(null)
  /** 明细「复制为新账单」带到记账页的种子；表单消费后清空 */
  const [entryCopySeed, setEntryCopySeed] = useState<ExpenseCopySeed | null>(null)
  /** 每次复制递增，迫使记账表单 remount 以吃进新种子 */
  const [entryCopyNonce, setEntryCopyNonce] = useState(0)
  const formRef = useRef<HTMLDivElement>(null)
  const selectedTripRef = useRef(selectedTrip)
  const activeTabRef = useRef(activeTab)
  const editingIdRef = useRef(editingId)
  const listComposerRef = useRef(listComposer)
  const detailReturnTabRef = useRef(detailReturnTab)
  // 首页上一次按返回的时间戳，用来判断 2000ms 内的第二次按压是否退出。
  const lastBackTimeRef = useRef(0)
  // 返回键监听只在挂载时注册一次，闭包里的 state 会过期，所以每次渲染把最新值写入 ref。
  selectedTripRef.current = selectedTrip
  activeTabRef.current = activeTab
  editingIdRef.current = editingId
  listComposerRef.current = listComposer
  detailReturnTabRef.current = detailReturnTab

  // 关掉足迹内记一笔后清掉带入分类 / 收支，避免下次误用
  useEffect(() => {
    if (!listComposer) {
      setComposeCategory(null)
      setComposeTransactionType(null)
    }
  }, [listComposer])

  /**
   * 读取当前历史条目。state 为空时返回 null，调用方再决定要不要补一条 guard。
   */
  function readNavState(): NavState | null {
    return (window.history.state as NavState | null) ?? null
  }

  /**
   * 压一条 guard。系统返回会先弹出它，从而进入 handleAppBack，而不是直接离开 WebView。
   */
  function pushGuard() {
    window.history.pushState({ shilv: 'guard' } satisfies NavState, '')
  }

  /**
   * 回到记一笔时把历史收成 root + guard，避免栈里残留详情页，下一次返回又打开已关掉的行程。
   */
  function resetToRootHistory() {
    window.history.replaceState({ shilv: 'root' } satisfies NavState, '')
    pushGuard()
  }

  /**
   * 统一处理系统返回。优先级：扫码 > 弹窗/行程搜索 > 多选 > 足迹编辑 > 行程详情 > Tab > 再按退出。
   */
  function handleAppBack() {
    // 优先级 1 扫码浮层：硬件返回只关扫码。随后 pushGuard，补回被消费的历史，下一次返回仍留在应用内。
    if (tryCancelScanOverlay()) {
      pushGuard()
      return
    }

    // 优先级 2 可关闭层（CenterModal / ActionSheet / 账本·足迹页头搜索）：优先收起，不退出页、不提示再按退出。
    if (tryDismissTopModal()) {
      pushGuard()
      return
    }

    // 优先级 3 列表多选（账本 / 足迹 / 账单）：返回只退出多选，不切 Tab，也不退出应用。
    if (tryCancelSelectMode()) {
      pushGuard()
      return
    }

    // 优先级 3：足迹里正在编辑或记一笔。先回到列表侧，而不是退出应用。
    if (editingIdRef.current || listComposerRef.current) {
      const active = document.activeElement
      if (active instanceof HTMLElement) active.blur()
      setEditingId(null)
      setListComposer(false)
      setSelectedTrip(null)
      setActiveTab('list')
      window.scrollTo({ top: 0 })
      return
    }

    // 优先级 4：正在看某条旅行行程详情。从记账跳入则回记账；否则回足迹列表。
    if (selectedTripRef.current) {
      const returnTo = detailReturnTabRef.current
      setSelectedTrip(null)
      setDetailReturnTab(null)
      if (returnTo === 'entry') {
        setActiveTab('entry')
        resetToRootHistory()
      } else {
        if (readNavState()?.shilv === 'detail') {
          window.history.replaceState({ shilv: 'tab', tab: 'list' } satisfies NavState, '')
        }
        pushGuard()
      }
      window.scrollTo({ top: 0 })
      return
    }

    // 优先级 5：当前不是记一笔首页。先回首页，而不是直接退出。
    if (activeTabRef.current !== 'entry') {
      setActiveTab('entry')
      setEditingId(null)
      resetToRootHistory()
      window.scrollTo({ top: 0 })
      return
    }

    const now = Date.now()
    // 2000ms：两次返回的确认窗口。窗口内再按才退出，超时只提示并重新压一条 guard，防止误触直接退出。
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

  // 依赖 []：只在进入主界面时补一次历史。没有 shilv 标记就写成 root；栈顶不是 guard 再压一条，让第一次返回落到我们的处理函数。
  useEffect(() => {
    if (!readNavState()?.shilv) {
      window.history.replaceState({ shilv: 'root' } satisfies NavState, '')
    }
    if (readNavState()?.shilv !== 'guard') {
      pushGuard()
    }
  }, [])

  // 依赖 [activeTab]：只在页签变化时记住，刷新或从登录页回来能恢复上次的 Tab。
  useEffect(() => {
    try {
      sessionStorage.setItem('shilv.activeTab', activeTab)
    } catch {
      // 写入失败（配额、隐私模式）不影响切页，下次进入再回退默认 Tab。
    }
  }, [activeTab])

  // 依赖 []：监听器只绑一次，最新状态靠上面的 ref。浏览器没有 Capacitor 返回键，改听 popstate。
  useEffect(() => {
    // 原生壳会在 WebView 退出前拦截返回键/手势，所以这里走 Capacitor，而不是 popstate。
    if (Capacitor.isNativePlatform()) {
      let removed = false
      let handle: { remove: () => Promise<void> } | undefined
      void CapApp.addListener('backButton', () => {
        handleAppBack()
      }).then((listener) => {
        // removed 为真说明卸载已经发生、listener 才注册完，必须立刻 remove，否则离开页面后仍会收到返回键。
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
    // 依赖 []：键盘只跟视口和焦点有关，不随账本或账单重绑。
    const viewport = window.visualViewport

    function syncKeyboard() {
      // 没有 visualViewport（部分桌面浏览器）时退回 innerHeight，避免高度是 undefined。
      const height = window.visualViewport?.height ?? window.innerHeight
      // 0.85：视口高度降到屏高 85% 以下，视为键盘把页面顶起来了。
      const shrunk = height < window.innerHeight * 0.85
      const active = document.activeElement
      const typing =
        active instanceof HTMLElement &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.isContentEditable)
      // 0.95：正在输入且视口只略收缩也算键盘打开。部分 WebView 缩不到 85%，单靠上一行会漏。
      setIsKeyboardOpen(shrunk || (typing && height < window.innerHeight * 0.95))
    }

    function onFocusIn() {
      // 50ms：等焦点引起的视口动画落稳再量高度，避免读到过渡中的中间值。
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

  /**
   * 底栏切 Tab。离开明细时收起编辑和二级详情，并按 root / tab / detail 改写历史。
   */
  function handleTabChange(tab: TabId) {
    // 切 Tab 前先退出多选，避免带着选中态跨页
    tryCancelSelectMode()
    if (tab !== 'list') {
      setEditingId(null)
      setListComposer(false)
    }

    if (selectedTrip && tab !== 'list') {
      setSelectedTrip(null)
      setDetailReturnTab(null)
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

  /** 打开旅行行程详情，并压一条 detail 历史，使系统返回能先关掉详情。 */
  function openTrip(tripName: string) {
    setEditingId(null)
    setListComposer(false)
    setDetailReturnTab(null)
    setSelectedTrip(tripName)
    window.history.pushState({ shilv: 'detail', trip: tripName } satisfies NavState, '')
    window.scrollTo({ top: 0 })
  }

  /**
   * 从记账页统计条进入行程详情：切到足迹 Tab 展示详情，并记下 fromTab=entry，
   * 返回（按钮 / 物理键）时直接回到记账，不落在足迹列表。
   */
  function openTripFromEntry(tripName: string) {
    setEditingId(null)
    setListComposer(false)
    setActiveTab('list')
    setDetailReturnTab('entry')
    setSelectedTrip(tripName)
    window.history.pushState(
      { shilv: 'detail', trip: tripName, fromTab: 'entry' } satisfies NavState,
      '',
    )
    window.scrollTo({ top: 0 })
  }

  /**
   * 从记账页统计条进入日常明细：切到明细 Tab 直接看流水/统计（无二级套娃）。
   */
  function openDailyLedgerFromEntry() {
    setEditingId(null)
    setListComposer(false)
    setSelectedTrip(null)
    setDetailReturnTab(null)
    handleTabChange('list')
  }

  /** 关闭行程详情。从记账跳入则回记账；否则收成足迹 Tab 再压 guard。 */
  function closeTrip() {
    const returnTo = detailReturnTab
    setEditingId(null)
    setListComposer(false)
    setSelectedTrip(null)
    setDetailReturnTab(null)
    if (returnTo === 'entry') {
      setActiveTab('entry')
      resetToRootHistory()
    } else if (readNavState()?.shilv === 'detail') {
      window.history.replaceState({ shilv: 'tab', tab: 'list' } satisfies NavState, '')
      pushGuard()
    }
    window.scrollTo({ top: 0 })
  }

  /** 取消足迹里的编辑或记一笔，回到列表，不改账单。 */
  function handleCancelListForm() {
    const active = document.activeElement
    if (active instanceof HTMLElement) active.blur()
    setEditingId(null)
    setListComposer(false)
    // 日常若误留 selectedTrip（占位名），清掉以免壳层 unlock
    setSelectedTrip(null)
    setActiveTab('list')
    window.scrollTo({ top: 0 })
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }

  /**
   * 明细复制：关掉详情/编辑态，带着种子进记账 Tab。
   * 调用方需先 chooseTrip，保证记账页行程与源账单一致。
   */
  function openEntryWithCopy(seed: ExpenseCopySeed) {
    setEditingId(null)
    setListComposer(false)
    setSelectedTrip(null)
    setDetailReturnTab(null)
    setEntryCopySeed(seed)
    setEntryCopyNonce((value) => value + 1)
    setActiveTab('entry')
    resetToRootHistory()
    window.scrollTo({ top: 0 })
  }

  return {
    activeTab,
    setActiveTab,
    selectedTrip,
    setSelectedTrip,
    editingId,
    setEditingId,
    listComposer,
    setListComposer,
    composeCategory,
    setComposeCategory,
    composeTransactionType,
    setComposeTransactionType,
    entryCopySeed,
    setEntryCopySeed,
    entryCopyNonce,
    isKeyboardOpen,
    formRef,
    readNavState,
    pushGuard,
    resetToRootHistory,
    handleAppBack,
    handleTabChange,
    openTrip,
    openTripFromEntry,
    openDailyLedgerFromEntry,
    closeTrip,
    handleCancelListForm,
    openEntryWithCopy,
  }
}
