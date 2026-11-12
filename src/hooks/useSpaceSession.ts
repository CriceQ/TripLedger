// size-exempt: 账本会话切换/成员刷新/离开解散副作用一体，强相关不可拆
/**
 * @file 账本会话：初始化、切换、刷新、离开/解散、邀请加入后的落点
 */
import {
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import { fetchExpensesForSpaceSync } from '@/api/expenses'
import {
  isRequestAborted,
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
import type { Expense } from '@/types'
import { clearLogoutLocalCaches } from '@/lib/logoutCleanup'
import { DAILY_LEDGER_TRIP_NAME } from '@/utils/dailyLedger'
import { sortExpenses } from '@/utils/tripOverview'

/** 账单/行程控制器注入点（避免与 useExpensesController 循环依赖） */
export type SpaceSessionTripsApi = {
  setExpenses: Dispatch<SetStateAction<Expense[]>>
  setSavedTrips: Dispatch<SetStateAction<string[]>>
  setTripBudgets: Dispatch<SetStateAction<Record<string, number | null>>>
  setTripCreated: Dispatch<SetStateAction<Record<string, string>>>
}

type UseSpaceSessionArgs = {
  onSessionExpired: () => void
  onLogout: () => void
  tripsApiRef: MutableRefObject<SpaceSessionTripsApi>
}

/**
 * @description 账本生命周期与会话相关操作；账单/行程写入经 tripsApiRef 延迟绑定。
 */
export function useSpaceSession({
  onSessionExpired,
  onLogout,
  tripsApiRef,
}: UseSpaceSessionArgs) {
  const [spaces, setSpaces] = useState<SpaceInfo[]>([])
  const [currentSpaceId, setCurrentSpaceId] = useState<string | null>(null)
  const [spaceMemberCount, setSpaceMemberCount] = useState(0)
  const [spaceReady, setSpaceReady] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [bootNonce, setBootNonce] = useState(0)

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
   * 退出登录：退订实时通道、清会话与本机草稿缓存，再通知外层门闸。
   */
  function handleLogout() {
    void pb.collection('expenses').unsubscribe('*')
    void pb.collection('trips').unsubscribe('*')
    pb.authStore.clear()
    // 草稿 / pending / 本地账单镜像留给下一用户会串数据；邮箱记忆单独保留。
    clearLogoutLocalCaches()
    // 必须显式通知外层 App。切换 PocketBase 地址后，authStore.onChange 可能还绑在旧客户端上，清会话不一定触发它。
    onLogout()
  }

  /**
   * 按用户重新拉账本、人数和账单。preferredSpaceId 优先，其次当前账本，再其次列表第一本。
   */
  async function refreshUserData(preferredSpaceId?: string | null) {
    const userId = String(pb.authStore.record?.id ?? '')
    if (!userId) throw new Error('未登录')
    const api = tripsApiRef.current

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
      api.setExpenses([])
      return
    }

    if (nextSpaceId !== currentSpaceId) {
      chooseSpace(nextSpaceId)
    }

    const nextSpace = list.find((item) => item.id === nextSpaceId)
    const nextSpaceType = nextSpace?.spaceType ?? 'travel'

    // 人数和账单互不依赖，并行请求，缩短刷新等待。
    // daily 严禁 getFullList：门面返回 []，明细由流水分页负责。
    const [memberCount, expenseList] = await Promise.all([
      countSpaceMembersFast(nextSpaceId),
      fetchExpensesForSpaceSync(nextSpaceId, nextSpaceType),
    ])
    setSpaceMemberCount(memberCount)
    api.setExpenses(sortExpenses(expenseList))

    // daily 无全量账单时仍需占位行程「日常」；旅行则从已拉账单推导
    const expenseTrips =
      nextSpaceType === 'daily'
        ? [DAILY_LEDGER_TRIP_NAME]
        : expenseList.map((expense) => expense.tripName.trim()).filter(Boolean)
    try {
      api.setSavedTrips(await ensureTrips(expenseTrips, nextSpaceId))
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
        api.setTripBudgets(map)
        api.setTripCreated(createdMap)
      } catch {
        api.setTripBudgets({})
        api.setTripCreated({})
      }
    } catch {
      // 行程记录写失败时，用账单里的行程名去重兜底，足迹封面仍能列出来。
      api.setSavedTrips([...new Set(expenseTrips)])
      api.setTripBudgets({})
      api.setTripCreated({})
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chooseSpace],
  )

  /**
   * 离开或解散之后，从仍属于自己的账本里挑下一本；一本不剩就建默认账本。
   */
  const afterSpaceRemoved = useCallback(
    async (removedSpaceId: string) => {
      const userId = String(pb.authStore.record?.id ?? '')
      if (!userId) throw new Error('未登录')
      const api = tripsApiRef.current

      // 离开或解散后禁止再调 ensureUserSpaces：回收逻辑会把刚退出的账本又加回来。
      let list = (await listUserSpaces(userId)).filter((item) => item.id !== removedSpaceId)
      // 最后一本也离开了就必须有默认账本，否则没有 spaceId，账单页无法继续用。
      if (list.length === 0) {
        const displayName = String(pb.authStore.record?.name ?? '').trim()
        const emailPrefix = String(pb.authStore.record?.email ?? '')
          .split('@')[0]
          .trim()
        const created = await ensureDefaultSpace(
          userId,
          displayName || emailPrefix || '我',
        )
        list = [created]
      }

      setSpaces(list)
      const nextId = list[0]?.id || null
      if (!nextId) {
        setCurrentSpaceId(null)
        saveCurrentSpaceId(null)
        setSpaceMemberCount(0)
        api.setExpenses([])
        return
      }
      chooseSpace(nextId)
      const nextType = list.find((item) => item.id === nextId)?.spaceType ?? 'travel'
      // 切到剩余账本时，人数和账单一起拉；daily 不走 getFullList。
      const [memberCount, expenseList] = await Promise.all([
        countSpaceMembersFast(nextId),
        fetchExpensesForSpaceSync(nextId, nextType),
      ])
      setSpaceMemberCount(memberCount)
      api.setExpenses(sortExpenses(expenseList))
    },
    [chooseSpace, tripsApiRef],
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

  function retryBoot() {
    setLoadError('')
    setLoading(true)
    setBootNonce((n) => n + 1)
  }

  return {
    spaces,
    currentSpaceId,
    spaceMemberCount,
    spaceReady,
    loading,
    loadError,
    bootNonce,
    setLoading,
    setLoadError,
    chooseSpace,
    switchSpace,
    handleLogout,
    handleSpaceJoined,
    handleLeaveSpace,
    handleDissolveSpace,
    refreshSpaces,
    retryBoot,
  }
}
