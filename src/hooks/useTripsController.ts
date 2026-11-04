import {
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { deleteTripWithExpenses, ensureTrip, renameTrip } from '@/api/trips'
import { showToast } from '@/components/ui/Toast'
import { loadCurrentTrip, saveCurrentTrip } from '@/storage'
import type { Expense } from '@/types'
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
          a.localeCompare(b, 'zh'),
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
  }
}
