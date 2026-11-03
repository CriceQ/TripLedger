import type { RecordModel } from 'pocketbase'
import type { Category, Expense } from '../types'
import { CATEGORIES } from '../types'
import { pb } from './pocketbase'

export type ExpenseDraft = Omit<
  Expense,
  'id' | 'createdById' | 'createdByName' | 'created' | 'isPending'
>

function createdByMeta(record: RecordModel): { id: string; name: string } {
  const expanded = record.expand?.createdBy as RecordModel | undefined
  const raw = record.createdBy
  const id =
    (typeof expanded === 'object' && expanded ? String(expanded.id ?? '') : '') ||
    (typeof raw === 'string' ? raw : '') ||
    (typeof raw === 'object' && raw && 'id' in raw ? String((raw as { id: string }).id) : '')
  const name =
    String(expanded?.name ?? '').trim() ||
    String(expanded?.email ?? '')
      .split('@')[0]
      ?.trim() ||
    ''
  return { id: id.trim(), name }
}

export function toExpense(record: RecordModel): Expense {
  const category = String(record.category ?? '')
  const createdBy = createdByMeta(record)
  return {
    id: record.id,
    date: String(record.date ?? ''),
    time: String(record.time ?? ''),
    location: String(record.location ?? ''),
    tripName: String(record.tripName ?? ''),
    category: ((CATEGORIES as readonly string[]).includes(category)
      ? category
      : '其他') as Category,
    item: String(record.item ?? ''),
    amount: Number(record.amount) || 0,
    currency: String(record.currency ?? 'CNY'),
    paymentMethod: String(record.paymentMethod ?? ''),
    receipt: String(record.receipt ?? ''),
    note: String(record.note ?? ''),
    createdById: createdBy.id,
    createdByName: createdBy.name,
    created: String(record.created ?? '').trim(),
  }
}

function toPayload(draft: ExpenseDraft, spaceId: string, createdById?: string) {
  const payload: Record<string, unknown> = {
    date: draft.date,
    time: draft.time,
    location: draft.location,
    tripName: draft.tripName,
    category: draft.category,
    item: draft.item,
    amount: draft.amount,
    currency: draft.currency,
    paymentMethod: draft.paymentMethod,
    receipt: draft.receipt,
    note: draft.note,
    space: spaceId,
  }
  if (createdById) {
    payload.createdBy = createdById
  }
  return payload
}

export async function fetchExpenses(spaceId: string): Promise<Expense[]> {
  const id = spaceId.trim()
  if (!id) return []
  // Paginate instead of one giant getFullList — more reliable on mobile WebView.
  const records = await pb.collection('expenses').getFullList({
    filter: `space = "${id}"`,
    sort: '-date,-time',
    batch: 100,
    expand: 'createdBy',
    fields: '*,expand.createdBy.id,expand.createdBy.name,expand.createdBy.email',
    requestKey: `expenses:${id}`,
  })
  return records.map(toExpense)
}

export async function createExpense(draft: ExpenseDraft, spaceId: string): Promise<Expense> {
  const userId = String(pb.authStore.record?.id ?? '').trim()
  const record = await pb.collection('expenses').create(toPayload(draft, spaceId, userId || undefined), {
    expand: 'createdBy',
  })
  const expense = toExpense(record)
  if (!expense.createdByName && userId && expense.createdById === userId) {
    const selfName = String(pb.authStore.record?.name ?? '').trim()
    if (selfName) return { ...expense, createdByName: selfName }
  }
  return expense
}

export async function updateExpense(
  id: string,
  draft: ExpenseDraft,
  spaceId: string,
): Promise<Expense> {
  const record = await pb.collection('expenses').update(id, toPayload(draft, spaceId), {
    expand: 'createdBy',
  })
  return toExpense(record)
}

export async function deleteExpense(id: string): Promise<void> {
  await pb.collection('expenses').delete(id)
}
