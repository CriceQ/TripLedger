/**
 * @file App.tsx
 * @description 应用根组件。负责登录门闸、当前账本状态、底部 Tab、账单增删改查，以及系统返回键的处理顺序。
 *
 * - 登录门闸：向 PocketBase 刷新会话，且邮箱已验证后才进入主界面，否则停在登录页。
 * - 账本状态：账本列表、当前账本、成员数；切换、离开或解散后落在仍可访问的账本上。
 * - Tab：记一笔、足迹、账本、设置；用 sessionStorage 记住上次页签。
 * - 账单 CRUD：在线写入 PocketBase；断网或超时写入本地 pending，恢复网络后再合并上传。
 * - 返回键优先级：扫码浮层 > 列表多选（账本/足迹/账单）> 足迹里的编辑或记一笔 > 行程详情 > 非首页 Tab > 两秒内再按退出。
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { fetchExpenses } from '@/api/expenses'
import {
  isRequestAborted,
  needsForcedServerConfig,
  pb,
  withTimeout,
} from '@/api/pocketbase'
import {
  countSpaceMembersFast,
  dissolveSpace,
  ensureDefaultSpace,
  ensureUserSpaces,
  leaveSpace,
  listUserSpaces,
  loadSavedSpaceId,
  saveCurrentSpaceId,
  type SpaceInfo,
} from '@/api/spaces'
import { ensureTrips, fetchTrips, normalizeTripBudget } from '@/api/trips'
import CenterModal from '@/components/ui/CenterModal'
import DevEnvWatermark from '@/components/layout/DevEnvWatermark'
import Login from '@/pages/Login'
import { MainShell } from '@/components/layout/MainShell'
import { SelectionCopyMenu } from '@/components/ui/SelectionCopyMenu'
import { ToastHost } from '@/components/ui/Toast'
import { CurrentSpaceProvider } from '@/hooks/useCurrentSpace'
import { useAppNavigation } from '@/hooks/useAppNavigation'
import { useExpensesController } from '@/hooks/useExpensesController'
import { useInviteJoinFlow } from '@/hooks/useInviteJoinFlow'
import { useTripsController } from '@/hooks/useTripsController'
import { sortExpenses, buildTripOverview } from '@/utils/tripOverview'
import { ensureGlobalExchangeRates } from '@/utils/fetchExchangeRate'
import {
  clearInviteCodeFromUrl,
  readInviteCodeFromLocation,
  savePendingInviteCode,
} from '@/utils/inviteLink'

/**
 * 登录之后的主界面：账本与行程状态、四个 Tab、账单增删改查、离线队列和返回键。
 */
function MainApp({
  onSessionExpired,
  onLogout,
}: {
  onSessionExpired: () => void
  onLogout: () => void
}) {
  const [spaces, setSpaces] = useState<SpaceInfo[]>([])
  const [currentSpaceId, setCurrentSpaceId] = useState<string | null>(null)
  const [spaceMemberCount, setSpaceMemberCount] = useState(0)
  const [spaceReady, setSpaceReady] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [bootNonce, setBootNonce] = useState(0)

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

  const expensesCtrl = useExpensesController({
    currentSpaceId,
    spaceReady,
    bootNonce,
    onSessionExpired,
    editingId: nav.editingId,
    selectedTrip: nav.selectedTrip,
    setEditingId: nav.setEditingId,
    setListComposer: nav.setListComposer,
    setSelectedTrip: nav.setSelectedTrip,
    setActiveTab: nav.setActiveTab,
    formRef: nav.formRef,
    chooseTrip: (name) => chooseTripRef.current(name),
    setSavedTrips: (value) => setSavedTripsRef.current(value),
    setTripBudgets: (value) => setTripBudgetsRef.current(value),
    setTripCreated: (value) => setTripCreatedRef.current(value),
    readNavState: nav.readNavState,
    setLoading,
    setLoadError,
  })

  const tripsCtrl = useTripsController({
    currentSpaceId,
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

  // 启动时静默拉全局汇率（当日缓存则跳过）
  useEffect(() => {
    void ensureGlobalExchangeRates(false)
  }, [])

  // 依赖 [bootNonce, onSessionExpired]：重试递增 bootNonce 会重跑；会话失效回调变了也要重绑。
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
        // 无昵称时用邮箱前缀，再没有则用「我」，保证建默认账本时有显示名。
        // 12000ms：账本初始化的超时上限，弱网不再一直停在「同步中」。
        const list = await withTimeout(
          ensureUserSpaces(userId, displayName || email.split('@')[0] || '我'),
          12000,
          '账本初始化超时',
        )
        if (cancelled) return
        setSpaces(list)
        const saved = loadSavedSpaceId()
        // 上次记住的账本已不在列表里时用第一个；一个都没有则为 null，下面提示重试而不是崩溃。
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
        // 账本列表一就绪就结束整页 loading，账单改由后面的 effect 在后台拉，避免干等。
        setLoading(false)
      } catch (error) {
        // cancelled：重试或卸载后的过期响应直接丢掉，防止旧账本写回。
        // 请求被主动中止时不当成网络故障。非 Error 抛出也要有兜底句，避免提示空白。
        if (cancelled) return
        const message = isRequestAborted(error)
          ? '同步被中断，请重试'
          : error instanceof Error
            ? error.message
            : '群组初始化失败'
        // 这些文案和 401 表示会话已失效：去登录门闸，不要把 401 显示成普通加载失败。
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
      // 标记作废，防止这个 effect 的在途请求在重试之后落地。
      cancelled = true
    }
  }, [bootNonce, onSessionExpired])

  // 依赖 [currentSpaceId]：只有换账本才重数成员。没有账本时人数归零，标题不显示「N人」。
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
        // 人数接口失败不挡住足迹页，按 0 隐藏「N人」。cancelled 时不再写入，避免快速切账本把旧人数套到新账本上。
        if (!cancelled) setSpaceMemberCount(0)
      })
    return () => {
      // 账本已切换或组件卸载，丢弃还没回来的人数。
      cancelled = true
    }
  }, [currentSpaceId])

  /**
   * 写入当前账本 id，并记住到本地。账单重拉交给依赖 currentSpaceId 的 effect。
   */
  const chooseSpace = useCallback((id: string) => {
    setCurrentSpaceId(id)
    saveCurrentSpaceId(id)
  }, [])

  /**
   * 用户主动换账本。空白 id 或点中当前账本时直接返回，避免无意义的重载。
   */
  const switchSpace = useCallback(
    (id: string) => {
      const next = id.trim()
      if (!next || next === currentSpaceId) return
      // 这里只改账本 id。账单和行程由 currentSpaceId 的 effect 重拉，避免同一轮再打一遍 PocketBase。
      chooseSpace(next)
    },
    [chooseSpace, currentSpaceId],
  )

  /**
   * 退出登录：退订账单和行程的实时通道，清掉本地会话，并通知外层门闸。
   */
  function handleLogout() {
    void pb.collection('expenses').unsubscribe('*')
    void pb.collection('trips').unsubscribe('*')
    pb.authStore.clear()
    // 必须显式通知外层 App。切换 PocketBase 地址后，authStore.onChange 可能还绑在旧客户端上，清会话不一定触发它。
    onLogout()
  }

  /**
   * 按用户重新拉账本、人数和账单。preferredSpaceId 优先，其次当前账本，再其次列表第一本。
   */
  async function refreshUserData(preferredSpaceId?: string | null) {
    const userId = String(pb.authStore.record?.id ?? '')
    if (!userId) throw new Error('未登录')

    // 普通刷新不走 ensureUserSpaces 的回收：那会扫描全部账本，拖慢启动和同步。这里只 list。
    const list = await listUserSpaces(userId)
    setSpaces(list)

    // 空白的优先 id 当成没指定，继续用当前账本，避免 trim 出空串后匹配失败把用户甩到第一本。
    const preferred = preferredSpaceId?.trim() || ''
    const nextSpaceId =
      (preferred && list.find((item) => item.id === preferred)?.id) ||
      (currentSpaceId && list.find((item) => item.id === currentSpaceId)?.id) ||
      list[0]?.id ||
      null

    // 一本账本都没有时清空账单和人数，避免还显示上一本已经无权访问的数据。
    if (!nextSpaceId) {
      setCurrentSpaceId(null)
      saveCurrentSpaceId(null)
      setSpaceMemberCount(0)
      expensesCtrl.setExpenses([])
      return
    }

    if (nextSpaceId !== currentSpaceId) {
      chooseSpace(nextSpaceId)
    }

    // 人数和账单互不依赖，并行请求，缩短刷新等待。
    const [memberCount, expenseList] = await Promise.all([
      countSpaceMembersFast(nextSpaceId),
      fetchExpenses(nextSpaceId),
    ])
    setSpaceMemberCount(memberCount)
    expensesCtrl.setExpenses(sortExpenses(expenseList))

    const expenseTrips = expenseList.map((expense) => expense.tripName.trim()).filter(Boolean)
    try {
      tripsCtrl.setSavedTrips(await ensureTrips(expenseTrips, nextSpaceId))
      try {
        const rows = await fetchTrips(nextSpaceId)
        const map: Record<string, number | null> = {}
        const createdMap: Record<string, string> = {}
        for (const name of expenseTrips) {
          map[name] = null
          createdMap[name] = ''
        }
        for (const row of rows) {
          map[row.name] = normalizeTripBudget(row.budget)
          createdMap[row.name] = row.created
        }
        tripsCtrl.setTripBudgets(map)
        tripsCtrl.setTripCreated(createdMap)
      } catch {
        tripsCtrl.setTripBudgets({})
        tripsCtrl.setTripCreated({})
      }
    } catch {
      // 行程记录写失败时，用账单里的行程名去重兜底，足迹封面仍能列出来。
      tripsCtrl.setSavedTrips([...new Set(expenseTrips)])
      tripsCtrl.setTripBudgets({})
      tripsCtrl.setTripCreated({})
    }
  }

  /**
   * 加入账本后优先整页刷新。刷新失败时至少把这块账本插进本地列表并切过去。
   */
  const handleSpaceJoined = useCallback(
    async (space: SpaceInfo) => {
      try {
        await refreshUserData(space.id)
      } catch {
        // 全量刷新失败时，至少把刚加入的账本放进列表并切过去，避免界面仍停在旧账本。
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

  /**
   * 离开或解散之后，从仍属于自己的账本里挑下一本；一本不剩就建默认账本。
   */
  const afterSpaceRemoved = useCallback(
    async (removedSpaceId: string) => {
      const userId = String(pb.authStore.record?.id ?? '')
      if (!userId) throw new Error('未登录')

      // 离开或解散后禁止再调 ensureUserSpaces：回收逻辑会把刚退出的账本又加回来。
      let list = (await listUserSpaces(userId)).filter((item) => item.id !== removedSpaceId)
      // 最后一本也离开了就必须有默认账本，否则没有 spaceId，账单页无法继续用。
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
        expensesCtrl.setExpenses([])
        return
      }
      chooseSpace(nextId)
      // 切到剩余账本时，人数和账单一起拉，避免标题人数和列表不是同一本。
      const [memberCount, expenseList] = await Promise.all([
        countSpaceMembersFast(nextId),
        fetchExpenses(nextId),
      ])
      setSpaceMemberCount(memberCount)
      expensesCtrl.setExpenses(sortExpenses(expenseList))
    },
    [chooseSpace],
  )

  /** 退出账本成员关系，再按 afterSpaceRemoved 落到剩余账本。 */
  const handleLeaveSpace = useCallback(
    async (space: SpaceInfo) => {
      const userId = String(pb.authStore.record?.id ?? '')
      if (!userId) throw new Error('未登录')
      await leaveSpace(space, userId)
      await afterSpaceRemoved(space.id)
    },
    [afterSpaceRemoved],
  )

  /** 解散账本（创建者），再按 afterSpaceRemoved 落到剩余账本。 */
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
    // refreshUserData 每次渲染都读到最新账本；依赖只留 currentSpaceId，避免回调身份抖动让子组件无意义刷新。
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentSpaceId],
  )

  const inviteJoin = useInviteJoinFlow({
    enabled: spaceReady,
    onSpaceJoined: handleSpaceJoined,
    onJoinedNavigate: () => nav.handleTabChange('ledger'),
  })

  // 找不到这条（已删除或刚换了账本）时当没有编辑对象，表单不会拿到一份 undefined 字段去渲染。
  const editing = nav.editingId
    ? expensesCtrl.expenses.find((expense) => expense.id === nav.editingId)
    : undefined

  const entryTripOverview = useMemo(
    () => buildTripOverview(expensesCtrl.expenses, tripsCtrl.currentTrip),
    [expensesCtrl.expenses, tripsCtrl.currentTrip],
  )

  // 正在编辑或记一笔时不算详情页，边距和底栏留白按表单走，而不是全宽详情。
  const showTripDetail =
    nav.activeTab === 'list' &&
    Boolean(nav.selectedTrip) &&
    !editing &&
    !nav.listComposer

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
        <p className="px-5 py-3 text-center text-sm font-light leading-relaxed text-[#787774]">
          确认加入该账本吗？
          {inviteJoin.pendingCode ? (
            <span className="mt-2 block tracking-[0.2em] text-[#4a5568]">
              邀请码 {inviteJoin.pendingCode}
            </span>
          ) : null}
        </p>
      </CenterModal>
      <MainShell
        spaces={spaces}
        currentSpaceId={currentSpaceId}
        spaceMemberCount={spaceMemberCount}
        spaceReady={spaceReady}
        loading={loading}
        loadError={loadError}
        onRetry={() => {
          setLoadError('')
          setLoading(true)
          setBootNonce((n) => n + 1)
        }}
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
        selectedTrip={nav.selectedTrip}
        listedExpenses={tripsCtrl.listedExpenses}
        formRef={nav.formRef}
        onLogout={handleLogout}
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
        onDeleteExpense={(id) => {
          void expensesCtrl.deleteExpenseRecord(id)
        }}
        onDeleteExpenses={expensesCtrl.deleteExpenseRecords}
        onExportAll={() => {
          void expensesCtrl.handleExportExcel(expensesCtrl.expenses)
        }}
        onImportFile={expensesCtrl.handleImportFile}
        onOpenTrip={nav.openTrip}
        onNavigateToTripDetail={(tripName) => {
          nav.openTripFromEntry(tripName)
        }}
        onTabChange={nav.handleTabChange}
        onRenameTrip={tripsCtrl.handleRenameTrip}
        onDeleteTrip={tripsCtrl.handleDeleteTrip}
        onDeleteTrips={tripsCtrl.handleDeleteTrips}
        onRefreshTrips={tripsCtrl.refreshTrips}
      />
    </CurrentSpaceProvider>
  )
}

/**
 * 根组件，也是登录门闸：authReady 之前只显示加载；已验证会话进 MainApp，否则进 Login。
 */
function App() {
  const [authReady, setAuthReady] = useState(false)
  const [authed, setAuthed] = useState(false)
  const [sessionExpiredOpen, setSessionExpiredOpen] = useState(false)

  /**
   * 业务请求发现会话失效时调用：清掉本地登录态，回到登录页，并弹出说明。
   */
  const handleSessionExpired = useCallback(() => {
    pb.authStore.clear()
    setAuthed(false)
    setSessionExpiredOpen(true)
  }, [])

  /** 只关闭「登录已失效」弹窗。真正的重新登录由 Login 完成。 */
  const dismissSessionExpired = useCallback(() => {
    setSessionExpiredOpen(false)
  }, [])

  // 依赖 []：根组件只水合一次会话，并监听 PocketBase 客户端被替换（用户改了服务器地址）。
  // unsub 先做成空函数，bind 之前如果 cleanup 也能安全调用。
  useEffect(() => {
    let cancelled = false
    let unsub = () => {}

    async function hydrateAuth() {
      // 开源构建必须先配置自己的 PocketBase。这里清掉本地会话，避免沿用演示或别人的服务器登录态。
      if (needsForcedServerConfig()) {
        pb.authStore.clear()
        if (!cancelled) {
          setAuthed(false)
          setAuthReady(true)
        }
        return
      }

      // 本地 JWT 看起来还没过期，服务端仍可能已作废，所以进主界面前要向 users 再刷新一次。
      const hadSession = pb.authStore.isValid && Boolean(pb.authStore.record?.id)
      if (pb.authStore.isValid) {
        try {
          await pb.collection('users').authRefresh()
        } catch {
          // 刷新失败说明本地 JWT 已不能用，清掉它。进页前确实有过会话才弹窗，避免从未登录也弹「已失效」。
          pb.authStore.clear()
          if (!cancelled && hadSession) {
            setSessionExpiredOpen(true)
          }
        }
      }
      // 未验证邮箱不算登录成功。清掉半成品会话，门闸才会停在登录页，而不是进主界面后处处 403。
      if (pb.authStore.isValid && !pb.authStore.record?.verified) {
        pb.authStore.clear()
      }
      if (!cancelled) {
        // verified 缺失按未登录。cancelled 时不再 setState，避免写到已卸载的根组件。
        setAuthed(pb.authStore.isValid && Boolean(pb.authStore.record?.verified))
        setAuthReady(true)
      }
    }

    function bindAuthStore() {
      unsub()
      unsub = pb.authStore.onChange(() => {
        const ok = pb.authStore.isValid && Boolean(pb.authStore.record?.verified)
        // 登录过程中若变成「有效但未验证」，立刻清掉，避免这里把 authed 设为 true 闪进主界面。
        if (pb.authStore.isValid && !pb.authStore.record?.verified) {
          pb.authStore.clear()
        }
        setAuthed(ok)
      })
    }

    bindAuthStore()
    void hydrateAuth()

    // 设置页换了 PocketBase 地址会派发该事件。旧的 onChange 绑在旧客户端上，必须重绑并再水合。
    function onClientChanged() {
      bindAuthStore()
      void hydrateAuth()
    }
    window.addEventListener('shilv-pb-client-changed', onClientChanged)

    return () => {
      // 卸载后丢掉在途的 authRefresh 结果，并解除会话监听和客户端切换监听。
      cancelled = true
      unsub()
      window.removeEventListener('shilv-pb-client-changed', onClientChanged)
    }
  }, [])

  // 未登录时点开邀请链接：先把码存到本地，登录成功后再由 MainApp 弹出确认加入
  useEffect(() => {
    if (!authReady || authed) return
    const code = readInviteCodeFromLocation()
    if (!code) return
    savePendingInviteCode(code)
    clearInviteCodeFromUrl()
  }, [authReady, authed])

  return (
    <>
      <DevEnvWatermark />
      <ToastHost />
      <SelectionCopyMenu />
      {!authReady ? (
        <div className="mx-auto flex h-[100dvh] max-w-lg items-center justify-center bg-[#f5f5f4] text-sm font-light text-[#9b9a97]">
          加载中…
        </div>
      ) : authed ? (
        <MainApp
          onSessionExpired={handleSessionExpired}
          onLogout={() => {
            pb.authStore.clear()
            setAuthed(false)
          }}
        />
      ) : (
        <Login
          onAuthed={() => {
            // 只有会话有效且邮箱已验证才进主界面。Login 回调时若仍未验证，保持停在登录页。
            if (pb.authStore.isValid && pb.authStore.record?.verified) {
              setAuthed(true)
            }
          }}
        />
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
