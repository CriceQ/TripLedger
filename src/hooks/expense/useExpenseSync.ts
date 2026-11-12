// size-exempt: 账单离线队列/上线补传/冲突处理同一同步状态机，强相关不可拆
/**
 * @file 账单同步：首拉、Realtime 订阅、离线 pending 合并与补传
 */
import { useEffect, useRef, useState } from 'react'
import {
  createExpense,
  fetchExpensesForSpaceSync,
  toExpense,
} from '@/api/expenses'
import { DAILY_LEDGER_TRIP_NAME } from '@/utils/dailyLedger'
import {
  loadPendingExpenses,
  mergeExpensesWithPending,
  removePendingExpense,
  savePendingExpenses,
  toDraftFromPending,
} from '@/api/pendingExpenses'
import { isRequestAborted, pb, withTimeout } from '@/api/pocketbase'
import {
  ensureTrip,
  ensureTrips,
  fetchTrips,
  normalizeTripBudget,
} from '@/api/trips'
import { showToast } from '@/components/ui/Toast'
import { takeLocalTripNamesForMigration } from '@/lib/storage'
import type { Expense } from '@/types'
import { sortExpenses } from '@/utils/tripOverview'
import type { NavState } from '@/hooks/useAppNavigation'
import type { UseExpensesControllerArgs } from '@/hooks/expense/types'

type UseExpenseSyncArgs = Pick<
  UseExpensesControllerArgs,
  | 'currentSpaceId'
  | 'spaceType'
  | 'spaceReady'
  | 'bootNonce'
  | 'onSessionExpired'
  | 'setSelectedTrip'
  | 'setSavedTrips'
  | 'setTripBudgets'
  | 'setTripCreated'
  | 'readNavState'
  | 'setLoading'
  | 'setLoadError'
>

/**
 * @description 按账本拉取账单/行程、订阅实时事件，并在恢复网络时补传 pending。
 */
export function useExpenseSync({
  currentSpaceId,
  spaceType,
  spaceReady,
  bootNonce,
  onSessionExpired,
  setSelectedTrip,
  setSavedTrips,
  setTripBudgets,
  setTripCreated,
  readNavState,
  setLoading,
  setLoadError,
}: UseExpenseSyncArgs) {
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [expensesLoading, setExpensesLoading] = useState(false)
  const syncingPendingRef = useRef(false)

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
        /**
         * 日常账本：禁止 getFullList 整本拉取。
         * 流水走 useDailyFlowExpenses 分页；统计走区间拉取；此处只合并 pending + 占位行程。
         */
        const isDaily = spaceType === 'daily'
        // 15000ms：首屏账单拉取超时；daily 门面直接返回 []，不会打 getFullList。
        const list = await withTimeout(
          fetchExpensesForSpaceSync(spaceId, spaceType),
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
        const seed = isDaily
          ? [...new Set([...localTrips, DAILY_LEDGER_TRIP_NAME, ...expenseTrips])]
          : [...new Set([...localTrips, ...expenseTrips])]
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
  }, [currentSpaceId, spaceType, spaceReady, bootNonce, onSessionExpired])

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
          // 日常：禁止补传后 getFullList；只把剩余 pending 并回内存（已上传的由 Realtime/流水分页可见）。
          // 旅行：重拉整本，用服务端结果替换内存，再并上仍未传完的 pending。
          if (spaceType === 'daily') {
            setExpenses((current) =>
              sortExpenses(
                mergeExpensesWithPending(
                  current.filter((item) => !item.isPending),
                  currentSpaceId,
                ),
              ),
            )
          } else {
            const list = await withTimeout(
              fetchExpensesForSpaceSync(currentSpaceId, spaceType),
              15000,
              '账单同步超时',
            )
            setExpenses(
              sortExpenses(mergeExpensesWithPending(list, currentSpaceId)),
            )
          }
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

  return {
    expenses,
    setExpenses,
    expensesLoading,
  }
}
