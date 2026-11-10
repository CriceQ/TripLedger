// size-exempt: 账单 CRUD/保护/导入导出同一状态机，强相关不宜再拆
/**
 * @file 账单变更：CRUD、保护校验、导入导出与编辑态跳转
 */
import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
  createExpense,
  deleteExpense as removeExpense,
  updateExpense as saveExpense,
  type ExpenseDraft,
} from '@/api/expenses'
import {
  appendPendingExpense,
  buildPendingExpense,
  loadPendingExpenses,
  removePendingExpense,
  savePendingExpenses,
} from '@/api/pendingExpenses'
import { pb, withTimeout } from '@/api/pocketbase'
import { ensureTrip, ensureTrips } from '@/api/trips'
import { showToast } from '@/components/ui/Toast'
import { exportExpensesToExcel, parseSpreadsheetFile } from '@/utils/io/excel'
import type { Category, Expense, TransactionType } from '@/types'
import { CATEGORIES } from '@/types'
import { mapPool } from '@/utils/asyncPool'
import { sortExpenses } from '@/utils/tripOverview'
import { DAILY_LEDGER_TRIP_NAME } from '@/utils/dailyLedger'

/** 导入并发上限：过大易触发 PB/移动网「Something went wrong」 */
const IMPORT_CREATE_CONCURRENCY = 6
import {
  expenseProtectedToast,
  expenseProtectVerifyFailToast,
  resolveExpenseProtectedLive,
} from '@/lib/expenseProtection'
import type { UseExpensesControllerArgs } from '@/hooks/expense/types'

type UseExpenseMutationsArgs = Pick<
  UseExpensesControllerArgs,
  | 'currentSpaceId'
  | 'spaceType'
  | 'onSessionExpired'
  | 'editingId'
  | 'selectedTrip'
  | 'setEditingId'
  | 'setListComposer'
  | 'setComposeCategory'
  | 'setComposeTransactionType'
  | 'setSelectedTrip'
  | 'setActiveTab'
  | 'formRef'
  | 'chooseTrip'
  | 'setSavedTrips'
> & {
  expenses: Expense[]
  setExpenses: Dispatch<SetStateAction<Expense[]>>
}

/** @description 收起键盘并复位滚动，避免 Android WebView 缩放残留导致整页缩进 */
function blurActiveAndResetScroll() {
  const active = document.activeElement
  if (active instanceof HTMLElement) active.blur()
  window.scrollTo({ top: 0 })
  document.documentElement.scrollTop = 0
  document.body.scrollTop = 0
}

/** @description 把 PB 泛化「Something went wrong」转成人话 */
function formatImportError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '')
  if (/something went wrong/i.test(message) || /failed to fetch|network/i.test(message)) {
    return '导入失败：连接中断或请求过多，请稍后重试（大文件已改为分批写入）'
  }
  return message.trim() || '导入失败'
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

/**
 * @description 账单增删改、导入导出与编辑入口；依赖 sync 提供的 expenses 状态。
 */
export function useExpenseMutations({
  currentSpaceId,
  spaceType,
  onSessionExpired,
  editingId,
  selectedTrip,
  setEditingId,
  setListComposer,
  setComposeCategory,
  setComposeTransactionType,
  setSelectedTrip,
  setActiveTab,
  formRef,
  chooseTrip,
  setSavedTrips,
  expenses,
  setExpenses,
}: UseExpenseMutationsArgs) {
  const editGuardBusyRef = useRef(false)
  const [isImporting, setIsImporting] = useState(false)
  const [importTotal, setImportTotal] = useState(0)
  const [importProgress, setImportProgress] = useState(0)
  /** 批量删流水全屏遮罩 */
  const [isDeleting, setIsDeleting] = useState(false)
  /** 单条删除进行中的 id，防重复点 */
  const [deletingExpenseId, setDeletingExpenseId] = useState<string | null>(null)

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
      // 日常账本无行程详情：禁止写入 selectedTrip，否则返回后壳层 unlock 导致整页缩进
      if (spaceType !== 'daily') {
        const trip = next.tripName.trim()
        if (trip) setSelectedTrip(trip)
      } else {
        setSelectedTrip(null)
      }
      setActiveTab('list')
      blurActiveAndResetScroll()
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
      if (spaceType !== 'daily') {
        const trip = updated.tripName.trim()
        if (trip) setSelectedTrip(trip)
      } else {
        setSelectedTrip(null)
      }
      setActiveTab('list')
      blurActiveAndResetScroll()
      showToast('已保存修改')
    } catch (error) {
      // 更新失败留在编辑页，只提示。非 Error 抛出时也要有文案，避免 toast 空白。
      showToast(error instanceof Error ? error.message : '更新失败')
    }
  }

  /**
   * 删除一条账单。离线暂存只删本地队列；在线记录删服务端成功后再从列表移除。
   * 同 id 进行中直接忽略，防连点。
   */
  async function deleteExpenseRecord(id: string) {
    if (deletingExpenseId === id || isDeleting) return
    const target = expenses.find((item) => item.id === id)
    if (target && !(await guardProtectedMutation(target))) {
      return
    }
    // 与更新相同：local_ 没有服务端记录，只删本地，失败也不会留下脏的远程数据。
    if (id.startsWith('local_')) {
      removePendingExpense(id)
      setExpenses((current) => current.filter((expense) => expense.id !== id))
      if (editingId === id) setEditingId(null)
      showToast('已成功删除')
      return
    }
    setDeletingExpenseId(id)
    try {
      await removeExpense(id)
      setExpenses((current) => current.filter((expense) => expense.id !== id))
      if (editingId === id) setEditingId(null)
      showToast('已成功删除')
    } catch (error) {
      // 删除失败时列表保留该条，避免界面已经消失、服务端还在。
      showToast(
        error instanceof Error ? `删除失败，请重试：${error.message}` : '删除失败，请重试',
      )
    } finally {
      setDeletingExpenseId(null)
    }
  }

  /**
   * 并发批量删除账单；成功的从列表移除，全部失败则抛错给调用方。
   * 期间 isDeleting=true，App 层挂全屏 BusyOverlay。
   */
  async function deleteExpenseRecords(ids: string[]) {
    const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
    if (unique.length === 0) return
    if (isDeleting) return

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

    setIsDeleting(true)
    try {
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
        setExpenses((current) =>
          current.filter((expense) => !deletedSet.has(expense.id)),
        )
        if (editingId && deletedSet.has(editingId)) setEditingId(null)
      }

      if (failed > 0 && deleted.length === 0) {
        throw new Error('删除失败')
      }
      if (failed > 0) {
        showToast(`${deleted.length} 笔已删，${failed} 笔失败`)
      }
    } finally {
      setIsDeleting(false)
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
      // 日常：不写入 selectedTrip，避免返回明细后壳层误判「有行程」而 unlock 滚动
      if (spaceType !== 'daily' && expense.tripName.trim()) {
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

  /**
   * 在当前打开的行程里记一笔。
   * @param category 明细页当前筛选分类；「全部」或非法值时不预填，沿用草稿/上次分类。
   * @param transactionType 日常账本「+ 支出 / + 收入」预选。
   */
  function handleAddToTrip(category?: string, transactionType?: TransactionType) {
    // 旅行详情必有 selectedTrip；日常只用隐藏占位名，且不写入 selectedTrip
    const trip =
      spaceType === 'daily'
        ? DAILY_LEDGER_TRIP_NAME
        : selectedTrip?.trim() || ''
    if (!trip) return
    const preferred =
      category && (CATEGORIES as readonly string[]).includes(category)
        ? (category as Category)
        : null
    setComposeCategory(preferred)
    setComposeTransactionType(
      transactionType === 'income' || transactionType === 'expense'
        ? transactionType
        : null,
    )
    setEditingId(null)
    if (spaceType === 'daily') {
      setSelectedTrip(null)
    } else {
      chooseTrip(trip)
    }
    setListComposer(true)
    setActiveTab('list')
    blurActiveAndResetScroll()
  }

  /**
   * 足迹里的新增。addExpense 返回 false（没选账本或登录失效）时留在表单，不切回列表。
   */
  async function handleListAddExpense(draft: ExpenseDraft) {
    const ok = await addExpense(draft)
    if (!ok) return
    setListComposer(false)
    if (spaceType === 'daily') setSelectedTrip(null)
    setActiveTab('list')
    blurActiveAndResetScroll()
  }

  /**
   * @description 导出给定账单。日常/旅行走不同表头；取消分享时静默返回。
   * 日常成功统一提示「导出成功」；原生「保存到本地」另有路径 Toast。
   */
  async function handleExportExcel(list: Expense[]) {
    try {
      const result = await exportExpensesToExcel(list, spaceType)
      if (result === 'cancelled') return
      if (result === 'saved') return
      showToast('导出成功')
    } catch (error) {
      const message = error instanceof Error ? error.message : '导出失败'
      if (/cancel|abort|canceled|cancelled/i.test(message)) return
      showToast(message)
    }
  }

  /**
   * 把表格导入当前账本。
   * 旅行：先 ensureTrips 再入库。
   * 日常：解析器已强制 tripName=「日常」+ 收支类型；此处绝不创建/匹配 Trip 记录。
   * 大批量有限并发 + 全屏进度；单条成功即推进 importProgress。
   */
  function handleImportFile(file: File): Promise<void> {
    if (!currentSpaceId) {
      showToast('请先选择群组')
      return Promise.resolve()
    }
    if (isImporting) {
      showToast('正在导入中，请稍候')
      return Promise.resolve()
    }

    const spaceId = currentSpaceId
    const importSpaceType = spaceType
    const created: Expense[] = []

    return (async () => {
      setIsImporting(true)
      setImportProgress(0)
      setImportTotal(0)

      try {
        const { drafts, skipped } = await parseSpreadsheetFile(
          file,
          importSpaceType,
        )
        if (drafts.length === 0) {
          showToast(
            skipped > 0
              ? `成功导入 0 笔，跳过 ${skipped} 笔无效数据`
              : '未解析到有效数据',
          )
          return
        }

        setImportTotal(drafts.length)

        if (importSpaceType === 'daily') {
          setSavedTrips((current) => {
            if (current.includes(DAILY_LEDGER_TRIP_NAME)) return current
            return [...current, DAILY_LEDGER_TRIP_NAME]
          })
        } else {
          const tripNames = [
            ...new Set(
              drafts.map((draft) => draft.tripName.trim()).filter(Boolean),
            ),
          ]
          const ensured = await ensureTrips(tripNames, spaceId)
          setSavedTrips((current) => {
            const merged = new Set([...current, ...ensured, ...tripNames])
            return [...merged]
          })
        }

        await mapPool(drafts, IMPORT_CREATE_CONCURRENCY, async (draft) => {
          const row = await createExpense(draft, spaceId)
          created.push(row)
          setImportProgress(created.length)
          return row
        })

        const createdIds = new Set(created.map((item) => item.id))
        setExpenses((prev) =>
          sortExpenses([
            ...prev.filter((item) => !createdIds.has(item.id)),
            ...created,
          ]),
        )
        // 让用户看见 100% 完成态再收遮罩
        await sleep(500)
        showToast(`成功导入 ${created.length} 条账单`)
      } catch (error) {
        if (created.length > 0) {
          const createdIds = new Set(created.map((item) => item.id))
          setExpenses((prev) =>
            sortExpenses([
              ...prev.filter((item) => !createdIds.has(item.id)),
              ...created,
            ]),
          )
          showToast(`导入中断，已成功保存 ${created.length} 条`)
        } else {
          showToast(formatImportError(error))
        }
      } finally {
        setIsImporting(false)
        setImportProgress(0)
        setImportTotal(0)
      }
    })()
  }

  return {
    addExpense,
    updateExpenseRecord,
    deleteExpenseRecord,
    deleteExpenseRecords,
    handleEdit,
    handleAddToTrip,
    handleListAddExpense,
    handleExportExcel,
    handleImportFile,
    isImporting,
    importTotal,
    importProgress,
    isDeleting,
    deletingExpenseId,
  }
}
