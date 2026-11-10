/**
 * @file 离线/失败暂存账单（localStorage）
 * @description
 * 网络不可达或创建失败时，把草稿落到本地，列表用 merge 与服务器结果合并展示。
 * 仅当 id 以 `local_` 开头且带 spaceId 才视为合法 pending，避免脏数据污染列表。
 */
import type { ExpenseDraft } from '@/api/expenses'
import { readProtectMyExpenses } from '@/api/userPreferences'
import type { Expense } from '@/types'

/** localStorage 键：跨账本的 pending 账单数组 */
const PENDING_KEY = 'pending_expenses'

/**
 * 本地暂存账单：在 Expense 上标记 isPending，并绑定所属 spaceId，
 * 防止切换账本时把 A 账本的离线条目混进 B。
 */
export type PendingExpense = Expense & {
  isPending: true
  spaceId: string
}

/**
 * @description 运行时类型守卫：过滤 localStorage 里损坏或过期结构
 * @param value JSON 解析后的单项
 * @returns 是否为合法 PendingExpense
 */
function isPendingExpense(value: unknown): value is PendingExpense {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (
    record.isPending === true &&
    typeof record.id === 'string' &&
    // 服务端 PB id 不会以 local_ 开头；用此前缀区分未同步条目
    record.id.startsWith('local_') &&
    typeof record.spaceId === 'string' &&
    record.spaceId.trim() !== ''
  )
}

/**
 * @description 读取并校验全部 pending；解析失败返回空数组，避免整页崩溃
 * @returns 合法的 PendingExpense 列表
 */
export function loadPendingExpenses(): PendingExpense[] {
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isPendingExpense)
  } catch {
    // JSON 损坏或存储异常：丢弃脏数据，从空列表恢复
    return []
  }
}

/**
 * @description 整体覆盖写入 pending 列表
 * @param list 当前完整 pending 数组
 */
export function savePendingExpenses(list: PendingExpense[]): void {
  localStorage.setItem(PENDING_KEY, JSON.stringify(list))
}

/**
 * @description 按账本过滤 pending，供列表合并与同步使用
 * @param spaceId 当前账本 id
 * @returns 属于该账本的 pending
 */
export function pendingForSpace(spaceId: string): PendingExpense[] {
  const id = spaceId.trim()
  if (!id) return []
  return loadPendingExpenses().filter((item) => item.spaceId === id)
}

/**
 * @description
 * 将服务器账单与本地 pending 合并；若服务器已有同 id（极少见），丢弃 pending 副本防重复。
 * @param server 当前账本已拉取的服务端账单
 * @param spaceId 当前账本 id
 * @returns 合并后的展示列表
 */
export function mergeExpensesWithPending(
  server: Expense[],
  spaceId: string,
): Expense[] {
  const pending = pendingForSpace(spaceId)
  if (pending.length === 0) return server
  const serverIds = new Set(server.map((item) => item.id))
  return [...server, ...pending.filter((item) => !serverIds.has(item.id))]
}

/**
 * @description 由草稿构造本地 pending 记录（临时 id + 当前用户元数据）
 * @param draft 表单草稿
 * @param spaceId 所属账本
 * @param self 当前登录用户 id/name（用于列表展示记账人）
 * @returns 可写入 localStorage 的 PendingExpense
 */
export function buildPendingExpense(
  draft: ExpenseDraft,
  spaceId: string,
  self: { id: string; name: string },
): PendingExpense {
  return {
    ...draft,
    // Date.now + 短随机：降低同一毫秒连点产生撞 id 的概率
    id: `local_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
    createdById: self.id,
    createdByName: self.name,
    createdByProtectMyExpenses: readProtectMyExpenses(),
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
    isPending: true,
    spaceId: spaceId.trim(),
  }
}

/**
 * @description 把 pending 还原为可编辑的 ExpenseDraft（编辑离线条目时用）
 * @param expense 本地 pending
 * @returns 不含 id/创建人元数据的草稿
 */
export function toDraftFromPending(expense: PendingExpense): ExpenseDraft {
  return {
    date: expense.date,
    time: expense.time,
    location: expense.location,
    tripName: expense.tripName,
    category: expense.category,
    item: expense.item,
    amount: expense.amount,
    currency: expense.currency,
    paymentMethod: expense.paymentMethod,
    receipt: expense.receipt,
    note: expense.note,
    transactionType: expense.transactionType ?? 'expense',
    metadata: expense.metadata,
  }
}

/**
 * @description 追加一条 pending；同 id 先删后插，保证置顶且不重复
 * @param expense 待写入条目
 */
export function appendPendingExpense(expense: PendingExpense): void {
  const current = loadPendingExpenses().filter((item) => item.id !== expense.id)
  savePendingExpenses([expense, ...current])
}

/**
 * @description 按 id 移除 pending（同步成功或用户删除离线条目时）
 * @param id pending 的 local_ id
 */
export function removePendingExpense(id: string): void {
  savePendingExpenses(loadPendingExpenses().filter((item) => item.id !== id))
}
