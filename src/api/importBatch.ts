/**
 * @file 备份恢复 · 服务端批量写入客户端
 * @description 调用 pb_hooks `POST /api/import/expenses-batch`（单批最多 500）。
 */
import { pb } from '@/api/pocketbase'
import type { BackupExpense } from '@/utils/backup/types'

export const EXPENSE_IMPORT_BATCH_SIZE = 500

export type ExpenseBatchItem = {
  spaceId: string
  date: string
  time: string
  location: string
  tripName: string
  category: string
  item: string
  amount: number
  currency: string
  paymentMethod: string
  receipt: string
  note: string
  transactionType: string
  metadata?: Record<string, string>
}

export type ExpenseBatchResult = {
  inserted: number
  skipped: number
}

/**
 * @description 将已 remap spaceId 的账单按批写入；404 表示服务端尚未挂 hooks。
 */
export async function postExpensesBatch(
  expenses: ExpenseBatchItem[],
): Promise<ExpenseBatchResult> {
  if (expenses.length === 0) return { inserted: 0, skipped: 0 }
  if (expenses.length > EXPENSE_IMPORT_BATCH_SIZE) {
    throw new Error(`单批最多 ${EXPENSE_IMPORT_BATCH_SIZE} 条`)
  }
  return pb.send<ExpenseBatchResult>('/api/import/expenses-batch', {
    method: 'POST',
    body: { expenses },
  })
}

/** @description 从备份行 + 新 spaceId 组装批写入体（去掉旧 id） */
export function toExpenseBatchItem(
  row: BackupExpense,
  newSpaceId: string,
  category: string,
  transactionType: string,
): ExpenseBatchItem {
  return {
    spaceId: newSpaceId,
    date: String(row.date ?? ''),
    time: String(row.time ?? ''),
    location: String(row.location ?? ''),
    tripName: String(row.tripName ?? ''),
    category,
    item: String(row.item ?? ''),
    amount: Number(row.amount) || 0,
    currency: String(row.currency ?? 'CNY') || 'CNY',
    paymentMethod: String(row.paymentMethod ?? ''),
    receipt: String(row.receipt ?? ''),
    note: String(row.note ?? ''),
    transactionType,
    ...(row.metadata && typeof row.metadata === 'object'
      ? { metadata: row.metadata }
      : {}),
  }
}
