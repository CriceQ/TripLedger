import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react'
import { Capacitor } from '@capacitor/core'
import {
  createExpense,
  deleteExpense as removeExpense,
  fetchExpenses,
  toExpense,
  updateExpense as saveExpense,
  type ExpenseDraft,
} from '@/api/expenses'
import {
  appendPendingExpense,
  buildPendingExpense,
  loadPendingExpenses,
  mergeExpensesWithPending,
  removePendingExpense,
  savePendingExpenses,
  toDraftFromPending,
} from '@/api/pendingExpenses'
import { isRequestAborted, pb, withTimeout } from '@/api/pocketbase'
import { ensureTrip, ensureTrips, fetchTrips, normalizeTripBudget } from '@/api/trips'
import type { TabId } from '@/components/layout/BottomNav'
import { showToast } from '@/components/ui/Toast'
import { exportExpensesToExcel, parseSpreadsheetFile } from '@/excel'
import { takeLocalTripNamesForMigration } from '@/storage'
import type { Expense } from '@/types'
import { sortExpenses } from '@/utils/tripOverview'
import type { NavState } from '@/hooks/useAppNavigation'
import {
  expenseProtectedToast,
  expenseProtectVerifyFailToast,
  resolveExpenseProtectedLive,
} from '@/lib/expenseProtection'

type UseExpensesControllerArgs = {
  currentSpaceId: string | null
  spaceReady: boolean
  bootNonce: number
  onSessionExpired: () => void
  editingId: string | null
  selectedTrip: string | null
  setEditingId: Dispatch<SetStateAction<string | null>>
  setListComposer: Dispatch<SetStateAction<boolean>>
  setSelectedTrip: Dispatch<SetStateAction<string | null>>
  setActiveTab: Dispatch<SetStateAction<TabId>>
  formRef: RefObject<HTMLDivElement | null>
  chooseTrip: (name: string | null) => void
  setSavedTrips: Dispatch<SetStateAction<string[]>>
  setTripBudgets: Dispatch<SetStateAction<Record<string, number | null>>>
  setTripCreated: Dispatch<SetStateAction<Record<string, string>>>
  readNavState: () => NavState | null
  setLoading: Dispatch<SetStateAction<boolean>>
  setLoadError: Dispatch<SetStateAction<string>>
}

/**
 * 账单 CRUD、pending 合并同步、编辑态跳转、导入导出，以及按账本拉取并订阅实时事件。
 */
export function useExpensesController({
  currentSpaceId,
  spaceReady,
  bootNonce,
  onSessionExpired,
  editingId,
  selectedTrip,
  setEditingId,
  setListComposer,
  setSelectedTrip,
  setActiveTab,
  formRef,
  chooseTrip,
  setSavedTrips,
  setTripBudgets,
  setTripCreated,
  readNavState,
  setLoading,
  setLoadError,
}: UseExpensesControllerArgs) {
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [expensesLoading, setExpensesLoading] = useState(false)
  const syncingPendingRef = useRef(false)
  const editGuardBusyRef = useRef(false)

  /** 把某创建者的最新保护开关写回内存列表，锁标与后续拦截立刻一致 */
  function patchCreatorProtectFlag(creatorId: string, protect: boolean) {
    const id = creatorId.trim()
    if (!id) return
    setExpenses((current) =>
      current.map((item) =>
        item.createdById === id
          ? { ...item, createdByProtectMyExpenses: protect }
          : item,
      ),
    )
  }

  /**
   * @description 改删前实时核对创建者保护开关；拦截时 toast 并返回 false。
   */
  async function guardProtectedMutation(expense: Expense | undefined): Promise<boolean> {
    if (!expense) return false
    const selfId = String(pb.authStore.record?.id ?? '')
    try {
      const result = await resolveExpenseProtectedLive(expense, selfId)
      if (result.creatorId) {
        patchCreatorProtectFlag(result.creatorId, result.protectMyExpenses)
      }
      if (result.blocked) {
        showToast(expenseProtectedToast())
        return false
      }
      return true
    } catch {
      showToast(expenseProtectVerifyFailToast())
      return false
    }
  }

  // 依赖 [currentSpaceId, spaceReady, bootNonce, onSessionExpired]：换账本、账本刚就绪、手动重试或会话回调变化时重拉账单并重订订阅。
  // spaceReady 为 false 时直接返回，避免账本初始化还没完成就请求 expenses。
  useEffect(() => {
    if (!currentSpaceId || !spaceReady) return

    const spaceId = currentSpaceId
    let cancelled = false
    let unsubExpenses: (() => void) | undefined
    let unsubTrips: (() => void) | undefined

    async function load() {
      // 软加载：只亮「账单同步中」，不要把整页打回「同步中」，否则切账本时主界面会闪掉。
      setExpensesLoading(true)
      setLoadError('')
      setSavedTrips([])
      setTripBudgets({})
      setTripCreated({})
      try {
        const localTrips = takeLocalTripNamesForMigration()
        // 15000ms：首屏账单拉取的超时上限，比账本初始化更宽，因为列表可能更大。
        const list = await withTimeout(
          fetchExpenses(spaceId),
          15000,
          '账单同步超时',
        )
        if (cancelled) return
        // 服务端列表会盖掉内存状态，必须再并上这个账本的 pending，否则离线暂存一刷新就没了。
        setExpenses(sortExpenses(mergeExpensesWithPending(list, spaceId)))
        // 重拉后关掉行程详情。上一个账本的行程在新账本里可能不存在，不能沿用；历史若停在 detail 也收成足迹 Tab。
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
          setTripBudgets({})
          setTripCreated({})
        } else {
          try {
            const trips = await ensureTrips(seed, spaceId)
            if (!cancelled) setSavedTrips(trips)
            try {
              const rows = await fetchTrips(spaceId)
              if (!cancelled) {
                const map: Record<string, number | null> = {}
                const createdMap: Record<string, string> = {}
                for (const name of trips) {
                  map[name] = null
                  createdMap[name] = ''
                }
                for (const row of rows) {
                  map[row.name] = normalizeTripBudget(row.budget)
                  createdMap[row.name] = row.created
                }
                setTripBudgets(map)
                setTripCreated(createdMap)
              }
            } catch {
              // 预算字段尚未迁移时忽略，名称列表仍可用
            }
          } catch {
            // 服务端补齐行程失败时仍用本地名称，胶囊不空白，也不把整页打成加载失败。
            if (!cancelled) {
              setSavedTrips(seed)
              setTripBudgets({})
              setTripCreated({})
            }
          }
        }

        // 首屏列表画完再订实时。WebView 上订阅和首拉抢连接时，首屏容易超时。
        // 账单和行程分两张表：空行程没有 expense，只订账单表看不到新建的空行程。
        void pb
          .collection('expenses')
          .subscribe(
            '*',
            (event) => {
              // 订阅 filter 失效时，再按 record.space 丢掉别的账本，避免账单串台。space 为空的旧记录仍放行。
              const recordSpace = String(event.record.space ?? '')
              if (recordSpace && recordSpace !== spaceId) return
              setExpenses((current) => {
                if (event.action === 'create') {
                  const created = toExpense(event.record)
                  // 自己刚创建的实时事件可能还没带昵称。record 为空时 selfId 用空串，就不会误填别人的名字。
                  const selfId = String(pb.authStore.record?.id ?? '')
                  // realtime 通常不带 expand：保护开关从同创建者缓存或 authStore 推断
                  const siblingProtect = current.find(
                    (item) =>
                      item.createdById &&
                      item.createdById === created.createdById &&
                      item.createdByProtectMyExpenses,
                  )?.createdByProtectMyExpenses
                  const selfProtect =
                    created.createdById === selfId
                      ? Boolean(pb.authStore.record?.protectMyExpenses)
                      : false
                  const withMeta = {
                    ...created,
                    createdByName:
                      created.createdByName ||
                      (created.createdById === selfId
                        ? String(pb.authStore.record?.name ?? '').trim()
                        : ''),
                    createdByProtectMyExpenses:
                      created.createdByProtectMyExpenses ||
                      Boolean(siblingProtect) ||
                      selfProtect,
                  }
                  // 本地插入和实时 create 可能是同一条。已存在就别再追加，避免列表出现两条一样的账单。
                  const next = current.some((item) => item.id === withMeta.id)
                    ? current
                    : [...current, withMeta]
                  return sortExpenses(next)
                }
                if (event.action === 'update') {
                  const updated = toExpense(event.record)
                  const selfId = String(pb.authStore.record?.id ?? '')
                  return sortExpenses(
                    current.map((item) => {
                      if (item.id !== updated.id) return item
                      const createdById = updated.createdById || item.createdById
                      return {
                        ...updated,
                        // 更新事件若没带回创建者，保留列表里已有的，避免编辑一次作者被清空。
                        createdByName: updated.createdByName || item.createdByName,
                        createdById,
                        createdByProtectMyExpenses:
                          updated.createdByProtectMyExpenses ||
                          item.createdByProtectMyExpenses ||
                          (createdById === selfId &&
                            Boolean(pb.authStore.record?.protectMyExpenses)),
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
            // 切换账本发生在 subscribe resolve 之前时，立刻退订，不能把旧账本的订阅留在新账本上。
            if (cancelled) fn()
            else unsubExpenses = fn
          })
          // 实时订阅失败不影响已经拉到的列表，下次进入该账本会再订。
          .catch(() => {})

        void pb
          .collection('trips')
          .subscribe(
            '*',
            (event) => {
              // 行程订阅同样再滤一层 space。名字为空的事件丢掉，避免胶囊里出现空白行程。
              const recordSpace = String(event.record.space ?? '').trim()
              if (recordSpace && recordSpace !== spaceId) return
              const name = String(event.record.name ?? '').trim()
              if (!name) return
              if (event.action === 'delete') {
                setSavedTrips((current) => current.filter((item) => item !== name))
                setTripBudgets((current) => {
                  const { [name]: _removed, ...rest } = current
                  return rest
                })
                setTripCreated((current) => {
                  const { [name]: _removed, ...rest } = current
                  return rest
                })
                return
              }
              const budget = normalizeTripBudget(event.record.budget)
              const createdAt = String(event.record.created ?? '').trim()
              setSavedTrips((current) => {
                if (current.includes(name)) return current
                return [...current, name].sort((a, b) => a.localeCompare(b, 'zh'))
              })
              setTripBudgets((current) => ({ ...current, [name]: budget }))
              if (createdAt) {
                setTripCreated((current) => ({ ...current, [name]: createdAt }))
              }
            },
            { filter: `space = "${spaceId}"` },
          )
          .then((fn) => {
            // 与账单订阅相同：清理时若订阅才连上，马上退订，防止两个账本的行程事件叠在一起。
            if (cancelled) fn()
            else unsubTrips = fn
          })
          // 行程实时失败时保留这次 ensureTrips 得到的名称，不打断足迹页。
          .catch(() => {})
      } catch (error) {
        // 过期请求丢弃。中止与非 Error 抛出都要变成可读文案，不能把异常对象直接显示出来。
        if (cancelled) return
        const message = isRequestAborted(error)
          ? '同步被中断，请重试'
          : error instanceof Error
            ? error.message
            : '加载失败'
        // 拉账单时发现登录失效，走同一套门闸，不要留在半登录的主界面。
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
      // 换账本或卸载时作废本次加载，并退订。可选调用是因为订阅可能还没 resolve。
      cancelled = true
      unsubExpenses?.()
      unsubTrips?.()
    }
  }, [currentSpaceId, spaceReady, bootNonce, onSessionExpired])

  /**
   * 在线保存走不通时，把草稿放进本地 pending 并立刻插进列表，返回 true 表示界面可以当「已收下」。
   */
  function stashExpenseLocally(
    draft: ExpenseDraft,
    spaceId: string,
    toastMessage = '当前无网络，已暂存至本地',
  ): boolean {
    const selfId = String(pb.authStore.record?.id ?? '')
    // record 为空或没有昵称时作者显示「我」，避免暂存账单的创建者是空白。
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
    showToast(toastMessage)
    return true
  }

  /**
   * 新增账单。明确离线时直接暂存；在线则先确保行程再创建。失败且不是登录失效时同样暂存。
   * 返回 false 表示没有收下（未选账本或登录已失效），调用方不要清空表单。
   */
  async function addExpense(draft: ExpenseDraft): Promise<boolean> {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      return false
    }
    const spaceId = currentSpaceId

    // 没有 navigator 的环境不走离线短路。明确离线则跳过 PocketBase，避免白等超时。
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return stashExpenseLocally(draft, spaceId)
    }

    try {
      if (draft.tripName.trim()) {
        // 8000ms：写账单前的附属请求，短于保存本身，避免行程接口挂死拖住整次提交。
        await withTimeout(ensureTrip(draft.tripName, spaceId), 8000, '创建行程超时')
      }
      // 12000ms：单笔保存的超时上限。超时会掉进下面的 catch，转本地暂存。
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
        // 登录失效不能塞进本地冒充成功，返回 false 让表单留着，并回到登录门闸。
        onSessionExpired()
        return false
      }
      // 登录失效已在上面返回。超时/断网/服务端校验失败都会到这里：先落本地防丢单。
      // 非网络类错误带上真实原因，避免一律显示「无网络」误导排查。
      const looksNetwork =
        /timeout|超时|network|failed to fetch|load failed|abort|ECONN|ENOTFOUND|offline/i.test(
          message,
        )
      if (!looksNetwork && message.trim()) {
        return stashExpenseLocally(
          draft,
          spaceId,
          `云端保存失败：${message.slice(0, 80)}，已暂存本地`,
        )
      }
      return stashExpenseLocally(draft, spaceId)
    }
  }

  /**
   * 把本地 pending 逐笔补传到对应账本。单笔失败留在队列，不中断其余笔。
   */
  async function syncPendingExpenses() {
    // 仍离线或还没有合法会话时不上传，等 online 或下次账本就绪再试。
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    if (!pb.authStore.isValid) return
    // 防止 online 事件和 effect 同时进入，把同一批 pending 上传两次。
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
            // 8000ms：补传前确保行程还在，超时则这笔留在 remaining。
            await withTimeout(ensureTrip(item.tripName, item.spaceId), 8000, '创建行程超时')
          }
          // 12000ms：单笔补传超时。超时算失败，留在队列里下次再试。
          await withTimeout(
            createExpense(toDraftFromPending(item), item.spaceId),
            12000,
            '同步超时',
          )
          removePendingExpense(item.id)
          uploaded += 1
        } catch {
          // 单笔失败（超时、校验、网络）留在 remaining，继续后面的 pending，不整批中断。
          remaining.push(item)
        }
      }

      savePendingExpenses(remaining)
      if (uploaded === 0) return

      if (currentSpaceId) {
        try {
          // 15000ms：补传成功后重拉，用服务端结果替换内存，再并上仍未传完的 pending。
          const list = await withTimeout(
            fetchExpenses(currentSpaceId),
            15000,
            '账单同步超时',
          )
          setExpenses(sortExpenses(mergeExpensesWithPending(list, currentSpaceId)))
        } catch {
          // 重拉失败时，用内存里已非 pending 的记录再并一次本地队列，避免刚传上去的仍显示成暂存，或把剩余暂存弄丢。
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
      // 无论成功、部分失败还是中途返回，都放开锁，否则以后的 online 事件再也补传不了。
      syncingPendingRef.current = false
    }
  }

  // 依赖 [spaceReady, currentSpaceId]：账本就绪或切换后，若在线且已有 pending，立刻补传。
  // 不把 syncPendingExpenses 放进依赖：它每次渲染都是新函数，放进去会反复上传。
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

  /**
   * 更新一条账单。local_ 前缀是离线暂存，只改本地队列；其余走 PocketBase 更新。
   */
  async function updateExpenseRecord(id: string, draft: ExpenseDraft) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      return
    }
    const existingOnline = expenses.find((item) => item.id === id)
    if (existingOnline && !(await guardProtectedMutation(existingOnline))) {
      return
    }
    // local_ 在服务端不存在，打更新接口一定会失败，所以只改本地队列。
    if (id.startsWith('local_')) {
      const existing = loadPendingExpenses().find((item) => item.id === id)
      if (!existing) {
        // 队列里已经没有这条（被别的同步清掉）时停止，避免写出一条孤儿编辑。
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
        createdByProtectMyExpenses: existing.createdByProtectMyExpenses,
        created: existing.created,
        updated: new Date().toISOString(),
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
      // 更新失败留在编辑页，只提示。非 Error 抛出时也要有文案，避免 toast 空白。
      showToast(error instanceof Error ? error.message : '更新失败')
    }
  }

  /**
   * 删除一条账单。离线暂存只删本地队列；在线记录删服务端成功后再从列表移除。
   */
  async function deleteExpenseRecord(id: string) {
    const target = expenses.find((item) => item.id === id)
    if (target && !(await guardProtectedMutation(target))) {
      return
    }
    // 与更新相同：local_ 没有服务端记录，只删本地，失败也不会留下脏的远程数据。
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
      // 删除失败时列表保留该条，避免界面已经消失、服务端还在。非 Error 同样给兜底文案。
      showToast(error instanceof Error ? error.message : '删除失败')
    }
  }

  /**
   * 并发批量删除账单；成功的从列表移除，全部失败则抛错给调用方。
   */
  async function deleteExpenseRecords(ids: string[]) {
    const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
    if (unique.length === 0) return

    const allowed: string[] = []
    let blocked = 0
    for (const id of unique) {
      const target = expenses.find((item) => item.id === id)
      if (target && !(await guardProtectedMutation(target))) {
        blocked += 1
        continue
      }
      allowed.push(id)
    }
    if (allowed.length === 0) {
      if (blocked > 0) return
      return
    }

    const results = await Promise.allSettled(
      allowed.map(async (id) => {
        if (id.startsWith('local_')) {
          removePendingExpense(id)
          return id
        }
        await removeExpense(id)
        return id
      }),
    )

    const deleted = results
      .filter((item): item is PromiseFulfilledResult<string> => item.status === 'fulfilled')
      .map((item) => item.value)
    const failed = results.length - deleted.length

    if (deleted.length > 0) {
      const deletedSet = new Set(deleted)
      setExpenses((current) => current.filter((expense) => !deletedSet.has(expense.id)))
      if (editingId && deletedSet.has(editingId)) setEditingId(null)
    }

    if (failed > 0 && deleted.length === 0) {
      throw new Error('删除失败')
    }
    if (failed > 0) {
      showToast(`${deleted.length} 笔已删，${failed} 笔失败`)
    }
  }

  /**
   * 从详情进入编辑。若账单带行程名，先把详情行程对齐到它，返回时还能回到同一条行程。
   * 进页前实时核对创建者保护开关，避免对方刚开启保护时仍能进入编辑。
   */
  async function handleEdit(id: string) {
    if (editGuardBusyRef.current) return
    const expense = expenses.find((item) => item.id === id)
    if (!expense) return
    editGuardBusyRef.current = true
    try {
      if (!(await guardProtectedMutation(expense))) return
      if (expense.tripName.trim()) {
        setSelectedTrip(expense.tripName.trim())
      }
      setListComposer(false)
      setEditingId(id)
      setActiveTab('list')
      requestAnimationFrame(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    } finally {
      editGuardBusyRef.current = false
    }
  }

  /** 在当前打开的行程里记一笔。没有选中行程时直接返回，避免写出空行程账单。 */
  function handleAddToTrip() {
    if (!selectedTrip) return
    setEditingId(null)
    chooseTrip(selectedTrip)
    setListComposer(true)
    setActiveTab('list')
    window.scrollTo({ top: 0 })
  }

  /**
   * 足迹里的新增。addExpense 返回 false（没选账本或登录失效）时留在表单，不切回列表。
   */
  async function handleListAddExpense(draft: ExpenseDraft) {
    const ok = await addExpense(draft)
    if (!ok) return
    setListComposer(false)
    setActiveTab('list')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** 导出给定账单。用户取消系统分享框时静默返回。 */
  async function handleExportExcel(list: Expense[]) {
    showToast(
      Capacitor.isNativePlatform()
        ? '请在弹出的系统窗口中选择保存位置'
        : '已开始下载',
    )
    try {
      await exportExpensesToExcel(list)
    } catch (error) {
      const message = error instanceof Error ? error.message : '导出失败'
      // 用户关掉分享/保存框时错误信息带 cancel 或 abort，这不是导出失败，不弹错误。
      if (/cancel|abort|canceled|cancelled/i.test(message)) return
      showToast(message)
    }
  }

  /**
   * 把表格导入当前账本：先确保行程，再逐笔创建。没有账本时不解析文件。
   */
  function handleImportFile(file: File) {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      return
    }
    const spaceId = currentSpaceId
    // 不阻塞点击处理；解析和 PocketBase 写入都在异步里，失败由 catch 提示，避免未处理的 rejection。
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
        const ensured = await ensureTrips(tripNames, spaceId)
        setSavedTrips((current) => {
          const merged = new Set([...current, ...ensured, ...tripNames])
          return [...merged]
        })

        const created = await Promise.all(
          drafts.map((draft) => createExpense(draft, spaceId)),
        )
        const createdIds = new Set(created.map((item) => item.id))
        // 实时订阅可能已经把这些新建记录推进列表。这里按 id 换掉旧的，避免一次导入在界面上出现两份。
        setExpenses((prev) =>
          sortExpenses([...prev.filter((item) => !createdIds.has(item.id)), ...created]),
        )
        showToast(`成功导入 ${created.length} 笔，跳过 ${skipped} 笔无效数据`)
      } catch (error) {
        // 解析或批量创建抛错时只提示，不把异常抛到渲染树。非 Error 抛出用兜底文案。
        showToast(error instanceof Error ? error.message : '导入失败')
      }
    })()
  }

  return {
    expenses,
    setExpenses,
    expensesLoading,
    addExpense,
    updateExpenseRecord,
    deleteExpenseRecord,
    deleteExpenseRecords,
    handleEdit,
    handleAddToTrip,
    handleListAddExpense,
    handleExportExcel,
    handleImportFile,
  }
}
