import {
  useCallback,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { fetchExpenses } from '@/api/expenses'
import {
  mergeExpensesWithPending,
} from '@/api/pendingExpenses'
import { withTimeout } from '@/api/pocketbase'
import {
  deleteTripWithExpenses,
  ensureTrip,
  fetchTripNames,
  renameTrip,
} from '@/api/trips'
import { showToast } from '@/components/ui/Toast'
import { loadCurrentTrip, saveCurrentTrip } from '@/storage'
import type { Expense } from '@/types'
import { compareTripNamesByPeriodDesc } from '@/utils/tripCover'
import { sortExpenses } from '@/utils/tripOverview'
import type { NavState } from '@/hooks/useAppNavigation'

type UseTripsControllerArgs = {
  currentSpaceId: string | null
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
  expenses,
  setExpenses,
  selectedTrip,
  setSelectedTrip,
  readNavState,
  pushGuard,
}: UseTripsControllerArgs) {
  const [currentTrip, setCurrentTrip] = useState<string | null>(() => loadCurrentTrip())
  const [savedTrips, setSavedTrips] = useState<string[]>([])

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
   * 在当前账本下确保一条行程存在。没有账本时只提示，不发请求。
   */
  async function handleCreateTrip(name: string) {
    if (!currentSpaceId) {
      showToast('请先选择账本')
      return
    }
    try {
      const saved = await ensureTrip(name, currentSpaceId)
      if (!saved) return
      setSavedTrips((current) =>
        current.includes(saved) ? current : [saved, ...current.filter((item) => item !== saved)],
      )
    } catch (error) {
      // 创建失败只提示，不把异常抛进渲染。非 Error 抛出时也要有一句可读文案。
      showToast(error instanceof Error ? error.message : '创建行程失败')
    }
  }

  /**
   * 重命名当前账本里的行程，并同步内存中的行程名和账单上的 tripName。
   * 没有账本时抛错，让确认框能停住，而不是静默成功。
   */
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
      const [names, list] = await Promise.all([
        withTimeout(fetchTripNames(spaceId), 15000, '行程同步超时'),
        withTimeout(fetchExpenses(spaceId), 15000, '账单同步超时'),
      ])
      setExpenses(sortExpenses(mergeExpensesWithPending(list, spaceId)))
      const fromExpenses = list
        .map((expense) => expense.tripName.trim())
        .filter(Boolean)
      setSavedTrips([...new Set([...names, ...fromExpenses])])
      // 350ms：极速刷新也给一句提示，避免用户以为没生效
      if (Date.now() - startedAt < 350) {
        await new Promise((resolve) => window.setTimeout(resolve, 350 - (Date.now() - startedAt)))
      }
      showToast('数据已更新')
    } catch {
      showToast('刷新失败，请检查网络')
    }
  }, [currentSpaceId, setExpenses])

  return {
    currentTrip,
    setCurrentTrip,
    savedTrips,
    setSavedTrips,
    tripChoices,
    listedExpenses,
    chooseTrip,
    handleCreateTrip,
    handleRenameTrip,
    handleDeleteTrip,
    handleDeleteTrips,
    refreshTrips,
  }
}
