import type { ExpenseDraft } from './expenses'
import type { Expense } from '../types'

const PENDING_KEY = 'pending_expenses'

export type PendingExpense = Expense & {
  isPending: true
  spaceId: string
}

function isPendingExpense(value: unknown): value is PendingExpense {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (
    record.isPending === true &&
    typeof record.id === 'string' &&
    record.id.startsWith('local_') &&
    typeof record.spaceId === 'string' &&
    record.spaceId.trim() !== ''
  )
}

export function loadPendingExpenses(): PendingExpense[] {
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isPendingExpense)
  } catch {
    return []
  }
}

export function savePendingExpenses(list: PendingExpense[]): void {
  localStorage.setItem(PENDING_KEY, JSON.stringify(list))
}

export function pendingForSpace(spaceId: string): PendingExpense[] {
  const id = spaceId.trim()
  if (!id) return []
  return loadPendingExpenses().filter((item) => item.spaceId === id)
}

export function mergeExpensesWithPending(
  server: Expense[],
  spaceId: string,
): Expense[] {
  const pending = pendingForSpace(spaceId)
  if (pending.length === 0) return server
  const serverIds = new Set(server.map((item) => item.id))
  return [...server, ...pending.filter((item) => !serverIds.has(item.id))]
}

export function buildPendingExpense(
  draft: ExpenseDraft,
  spaceId: string,
  self: { id: string; name: string },
): PendingExpense {
  return {
    ...draft,
    id: `local_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
    createdById: self.id,
    createdByName: self.name,
    created: new Date().toISOString(),
    isPending: true,
    spaceId: spaceId.trim(),
  }
}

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
  }
}

export function appendPendingExpense(expense: PendingExpense): void {
  const current = loadPendingExpenses().filter((item) => item.id !== expense.id)
  savePendingExpenses([expense, ...current])
}

export function removePendingExpense(id: string): void {
  savePendingExpenses(loadPendingExpenses().filter((item) => item.id !== id))
}
