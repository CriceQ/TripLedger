// size-exempt: 行程 CRUD/预算/批量删除与 expenses 联动同一控制器，强相关不宜再拆
import {
  useCallback,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { fetchExpensesForSpaceSync } from '@/api/expenses'
import type { SpaceType } from '@/types'
import {
  mergeExpensesWithPending,
} from '@/api/pendingExpenses'
import { isRequestAborted, withTimeout } from '@/api/pocketbase'
import {
  deleteTripWithExpenses,
  ensureTrip,
  fetchTrips,
  renameTrip,
  updateTripBudget,
} from '@/api/trips'
import { showToast } from '@/components/ui/Toast'
import { loadCurrentTrip, saveCurrentTrip } from '@/lib/storage'
import type { Expense } from '@/types'
import { DAILY_LEDGER_TRIP_NAME, isDateInRange, rangeThisMonth } from '@/utils/dailyLedger'
import { compareTripNamesByPeriodDesc } from '@/utils/tripCover'
import { sortExpenses } from '@/utils/tripOverview'
import type { NavState } from '@/hooks/useAppNavigation'

type UseTripsControllerArgs = {
  currentSpaceId: string | null
  /** 当前账本类型；daily 下拉刷新禁止整本 getFullList */
  spaceType?: SpaceType | null
  expenses: Expense[]
  setExpenses: Dispatch<SetStateAction<Expense[]>>
  selectedTrip: string | null
  setSelectedTrip: Dispatch<SetStateAction<string | null>>
  readNavState: () => NavState | null
  pushGuard: () => void
}

/**
 * 行程 create/rename/delete、chooseTrip，以及足迹封面用的 tripChoices / listedExpenses。
 */
export function useTripsController({
  currentSpaceId,
  spaceType = 'travel',
  expenses,
  setExpenses,
  selectedTrip,
  setSelectedTrip,
  readNavState,
  pushGuard,
}: UseTripsControllerArgs) {
  const [currentTrip, setCurrentTrip] = useState<string | null>(() => loadCurrentTrip())
  const [savedTrips, setSavedTrips] = useState<string[]>([])
  /** 行程名 → 预算（正数，基准币）；未设置不在 map 里或值为 null */
  const [tripBudgets, setTripBudgets] = useState<Record<string, number | null>>({})
  /** 行程名 → PocketBase created（ISO）；无服务端记录时为空串 */
  const [tripCreated, setTripCreated] = useState<Record<string, string>>({})

  function mergeBudgetMap(
    names: string[],
    budgets: Record<string, number | null>,
  ): Record<string, number | null> {
    const next: Record<string, number | null> = {}
    for (const name of names) {
      const key = name.trim()
      if (!key) continue
      next[key] = key in budgets ? budgets[key] : null
    }
    return next
  }

  function mergeCreatedMap(
    names: string[],
    created: Record<string, string>,
  ): Record<string, string> {
    const next: Record<string, string> = {}
    for (const name of names) {
      const key = name.trim()
      if (!key) continue
      next[key] = created[key] ?? ''
    }
    return next
  }

  /**
   * 行程胶囊和封面的数据源。按该行程最近一笔日期从新到旧；没有账单的行程用哨兵日期排到后面。
   * 依赖 [expenses, savedTrips]：账单或服务端行程名变化才重算。
   */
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
          // 9999-99-99：没有账单日期时的哨兵。降序比较里它更小，空行程会排在有日期的行程之后。
          (latestOf(b) || '9999-99-99').localeCompare(latestOf(a) || '9999-99-99') ||
          // 同最近日期时按行程名年月倒序（10 月在 6 月之上）
          compareTripNamesByPeriodDesc(a, b),
      )
      .map((name) => ({ name, dates: dates.get(name) ?? [] }))
  }, [expenses, savedTrips])

  /**
   * 当前打开的行程详情只看这一条行程。trim 后全等，避免首尾空格把同一行程拆开或串进别的行程。
   * 依赖 [expenses, selectedTrip]：账单或所选行程变化才重滤。
   */
  const listedExpenses = useMemo(() => {
    if (!selectedTrip) return []
    return expenses.filter((expense) => expense.tripName.trim() === selectedTrip)
  }, [expenses, selectedTrip])

  /**
   * 记一笔页选中的行程。空白名称当成未选择，避免把空 tripName 写进账单。
   */
  function chooseTrip(name: string | null) {
    // trim 后为空则存 null，表单和本地存储都按「未选行程」处理。
    const next = name?.trim() || null
    setCurrentTrip(next)
    saveCurrentTrip(next)
  }

  /**
   * 日常账本：确保隐藏占位行程「日常」存在并选中（PB tripName 必填）。
   * 不再按月自动创建行程卡片。
   */
  const ensureDailyLedgerTrip = useCallback(async (): Promise<string | null> => {
    if (!currentSpaceId) return null
    const target = DAILY_LEDGER_TRIP_NAME
    if (currentTrip?.trim() === target) return target
    try {
      const saved = await ensureTrip(target, currentSpaceId, null)
      if (!saved) return null
      setSavedTrips((current) =>
        current.includes(saved)
          ? current
          : [saved, ...current.filter((item) => item !== saved)],
      )
      setTripBudgets((current) =>
        saved in current ? current : { ...current, [saved]: null },
      )
      setTripCreated((current) =>
        current[saved]
          ? current
          : { ...current, [saved]: new Date().toISOString() },
      )
      if (currentTrip?.trim() !== saved) {
        setCurrentTrip(saved)
        saveCurrentTrip(saved)
      }
      return saved
    } catch (error) {
      showToast(error instanceof Error ? error.message : '准备日常账本失败')
      return null
    }
  }, [currentSpaceId, currentTrip])

  /**
   * 在当前账本下确保一条行程存在。没有账本时只提示，不发请求。
   * @param budget 选填正数预算；空/无效则不写字段
   */
  async function handleCreateTrip(name: string, budget?: number | null) {
    if (!currentSpaceId) {
      showToast('请先选择账本')
      return
    }
    try {
      const saved = await ensureTrip(name, currentSpaceId, budget)
      if (!saved) return
      setSavedTrips((current) =>
        current.includes(saved) ? current : [saved, ...current.filter((item) => item !== saved)],
      )
      setTripBudgets((current) => ({
        ...current,
        [saved]: budget != null && budget > 0 ? budget : null,
      }))
      setTripCreated((current) =>
        current[saved]
          ? current
          : { ...current, [saved]: new Date().toISOString() },
      )
    } catch (error) {
      // 创建失败只提示，不把异常抛进渲染。非 Error 抛出时也要有一句可读文案。
      showToast(error instanceof Error ? error.message : '创建行程失败')
    }
  }

  /**
   * 重命名当前账本里的行程，并同步内存中的行程名和账单上的 tripName。
   * 可同时写入预算（undefined 表示不改）。
   */
  async function handleRenameTrip(
    oldName: string,
    newName: string,
    budget?: number | null,
  ) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      throw new Error('请先选择群组')
    }
    const next = await renameTrip(oldName, newName, currentSpaceId)
    let nextBudget =
      budget === undefined
        ? (tripBudgets[oldName] ?? tripBudgets[next] ?? null)
        : budget
    if (budget !== undefined) {
      nextBudget = await updateTripBudget(next, currentSpaceId, budget)
    }
    setSavedTrips((current) => {
      const without = current.filter((item) => item !== oldName && item !== next)
      return [next, ...without]
    })
    setTripBudgets((current) => {
      const { [oldName]: _removed, ...rest } = current
      return { ...rest, [next]: nextBudget ?? null }
    })
    setTripCreated((current) => {
      const prevCreated = current[oldName] ?? current[next] ?? ''
      const { [oldName]: _removed, ...rest } = current
      return { ...rest, [next]: prevCreated }
    })
    setExpenses((current) =>
      current.map((expense) =>
        expense.tripName.trim() === oldName ? { ...expense, tripName: next } : expense,
      ),
    )
    if (currentTrip === oldName) chooseTrip(next)
    if (selectedTrip === oldName) setSelectedTrip(next)
  }

  /**
   * 删除当前账本中的行程及其账单，并清掉本地列表。若正打开这条详情，把历史从 detail 收回足迹 Tab。
   */
  async function handleDeleteTrip(name: string) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      throw new Error('请先选择群组')
    }
    await deleteTripWithExpenses(name, currentSpaceId)
    setSavedTrips((current) => current.filter((item) => item !== name))
    setTripBudgets((current) => {
      const { [name]: _removed, ...rest } = current
      return rest
    })
    setTripCreated((current) => {
      const { [name]: _removed, ...rest } = current
      return rest
    })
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

  /**
   * 并发批量删除行程（及其账单）。若含当前查看/记账行程，一并重置并退回足迹列表。
   */
  async function handleDeleteTrips(names: string[]) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      throw new Error('请先选择群组')
    }
    const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))]
    if (unique.length === 0) return

    const results = await Promise.allSettled(
      unique.map((name) => deleteTripWithExpenses(name, currentSpaceId)),
    )
    const deleted = unique.filter((_, index) => results[index]?.status === 'fulfilled')
    const failed = unique.length - deleted.length
    const deletedSet = new Set(deleted)

    if (deleted.length > 0) {
    setSavedTrips((current) => current.filter((item) => !deletedSet.has(item)))
    setTripBudgets((current) => {
      const next = { ...current }
      for (const name of deletedSet) delete next[name]
      return next
    })
    setTripCreated((current) => {
      const next = { ...current }
      for (const name of deletedSet) delete next[name]
      return next
    })
    setExpenses((current) =>
      current.filter((expense) => !deletedSet.has(expense.tripName.trim())),
    )
      if (currentTrip && deletedSet.has(currentTrip)) chooseTrip(null)
      if (selectedTrip && deletedSet.has(selectedTrip)) {
        setSelectedTrip(null)
        if (readNavState()?.shilv === 'detail') {
          window.history.replaceState({ shilv: 'tab', tab: 'list' } satisfies NavState, '')
          pushGuard()
        }
      }
    }

    if (failed > 0 && deleted.length === 0) {
      throw new Error('删除失败')
    }
    if (failed > 0) {
      showToast(`${deleted.length} 个已删，${failed} 个失败`)
    }
  }

  /**
   * 足迹下拉刷新：并行重拉行程名与账单，合并 pending 后一次性写回。
   * 成功轻提示「数据已更新」；失败保留旧列表并提示，避免「滑了没反应」。
   */
  const refreshTrips = useCallback(async () => {
    if (!currentSpaceId) {
      showToast('请先选择账本')
      return
    }
    const spaceId = currentSpaceId
    const startedAt = Date.now()
    try {
      // requestKey: null — 下拉刷新不被同账本其它拉取 autoCancel 顶掉（否则误报「刷新失败」）
      // allSettled — 行程/账单一侧失败不拖死另一侧
      const tripResult = await Promise.allSettled([
        withTimeout(fetchTrips(spaceId, { requestKey: null }), 15000, '行程同步超时'),
        // daily：门面返回 []，不打 getFullList；旅行：整本重拉
        withTimeout(
          fetchExpensesForSpaceSync(spaceId, spaceType, { requestKey: null }),
          15000,
          '账单同步超时',
        ),
      ])
      const tripRows =
        tripResult[0].status === 'fulfilled' ? tripResult[0].value : null
      const list =
        tripResult[1].status === 'fulfilled' ? tripResult[1].value : null

      if (list) {
        // 日常：只刷新当月，保留流水滚动已合并的其它月份，禁止空数组盖缓存
        if (spaceType === 'daily') {
          const month = rangeThisMonth()
          setExpenses((current) => {
            const kept = current.filter((row) => !isDateInRange(row.date, month))
            const map = new Map(kept.map((row) => [row.id, row]))
            for (const row of list) map.set(row.id, row)
            return sortExpenses(
              mergeExpensesWithPending([...map.values()], spaceId),
            )
          })
        } else {
          setExpenses(sortExpenses(mergeExpensesWithPending(list, spaceId)))
        }
      }
      if (tripRows) {
        const fromExpenses = (list ?? [])
          .map((expense) => expense.tripName.trim())
          .filter(Boolean)
        const names = tripRows.map((row) => row.name)
        const mergedNames = [...new Set([...names, ...fromExpenses])]
        const budgetMap: Record<string, number | null> = {}
        const createdMap: Record<string, string> = {}
        for (const row of tripRows) {
          budgetMap[row.name] = row.budget
          createdMap[row.name] = row.created
        }
        setSavedTrips(mergedNames)
        setTripBudgets(mergeBudgetMap(mergedNames, budgetMap))
        setTripCreated(mergeCreatedMap(mergedNames, createdMap))
      } else if (list) {
        // 仅账单成功：至少用账单里的行程名刷新封面列表
        const fromExpenses = [
          ...new Set(
            list.map((expense) => expense.tripName.trim()).filter(Boolean),
          ),
        ]
        if (fromExpenses.length > 0) {
          setSavedTrips((current) => [
            ...new Set([...fromExpenses, ...current]),
          ])
        }
      }

      if (!list && !tripRows) {
        const reason =
          tripResult[0].status === 'rejected'
            ? tripResult[0].reason
            : tripResult[1].status === 'rejected'
              ? tripResult[1].reason
              : null
        if (isRequestAborted(reason)) return
        throw reason instanceof Error
          ? reason
          : new Error('刷新失败，请检查网络')
      }

      // 350ms：极速刷新也给一句提示，避免用户以为没生效
      if (Date.now() - startedAt < 350) {
        await new Promise((resolve) => window.setTimeout(resolve, 350 - (Date.now() - startedAt)))
      }
      showToast('数据已更新')
    } catch (error) {
      if (isRequestAborted(error)) return
      showToast(error instanceof Error ? error.message : '刷新失败，请检查网络')
    }
  }, [currentSpaceId, spaceType, setExpenses])

  return {
    currentTrip,
    setCurrentTrip,
    savedTrips,
    setSavedTrips,
    tripBudgets,
    setTripBudgets,
    tripCreated,
    setTripCreated,
    tripChoices,
    listedExpenses,
    chooseTrip,
    ensureDailyLedgerTrip,
    handleCreateTrip,
    handleRenameTrip,
    handleDeleteTrip,
    handleDeleteTrips,
    refreshTrips,
  }
}
