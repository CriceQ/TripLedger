/**
 * @file 从备份 JSON 恢复数据
 * @description
 * 账本/行程少量串行创建；账单走 pb_hooks 批量写入（500/批），
 * hooks 不可用时回落 mapPool(8) 限流 create。
 */
import { ClientResponseError } from 'pocketbase'
import { pb } from '@/api/pocketbase'
import { createSpace } from '@/api/spaces'
import { normalizeTransactionType } from '@/api/expenses'
import {
  EXPENSE_IMPORT_BATCH_SIZE,
  postExpensesBatch,
  toExpenseBatchItem,
  type ExpenseBatchItem,
} from '@/api/importBatch'
import { coerceIncomeCategory } from '@/types'
import { mapPool } from '@/utils/asyncPool'
import { applyPreferences } from '@/utils/backup/preferencesBackup'
import {
  BACKUP_VERSION,
  type BackupExpense,
  type BackupPayload,
  type BackupSpace,
  type BackupTrip,
} from '@/utils/backup/types'

export type RestoreProgress = {
  done: number
  total: number
}

/**
 * @description 校验并解析备份 JSON；version 不匹配则抛错。
 */
export function parseBackupPayload(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('备份文件格式无效')
  }
  const data = raw as Record<string, unknown>
  const version = String(data.version ?? '').trim()
  if (!version) throw new Error('备份缺少 version 字段')
  if (version !== BACKUP_VERSION && !version.startsWith(`${BACKUP_VERSION}.`)) {
    throw new Error(`不支持的备份版本：${version}（当前支持 ${BACKUP_VERSION}）`)
  }

  const spaces = Array.isArray(data.spaces) ? data.spaces : []
  const trips = Array.isArray(data.trips) ? data.trips : []
  const expenses = Array.isArray(data.expenses) ? data.expenses : []

  return {
    version,
    exportDate: String(data.exportDate ?? ''),
    app: data.app != null ? String(data.app) : undefined,
    spaces: spaces as BackupSpace[],
    trips: trips as BackupTrip[],
    expenses: expenses as BackupExpense[],
    preferences:
      data.preferences && typeof data.preferences === 'object'
        ? (data.preferences as BackupPayload['preferences'])
        : undefined,
  }
}

function isBatchApiMissing(error: unknown): boolean {
  if (error instanceof ClientResponseError) {
    return error.status === 404
  }
  const msg = error instanceof Error ? error.message : String(error ?? '')
  return msg.includes('404') || /not found/i.test(msg)
}

/** @description 把备份账单 remap 成批写入体 */
function buildBatchItems(
  expenses: BackupExpense[],
  spaceMap: Map<string, string>,
): ExpenseBatchItem[] {
  const items: ExpenseBatchItem[] = []
  for (const row of expenses) {
    const oldSpaceId = String(row.spaceId ?? '').trim()
    const newSpaceId = spaceMap.get(oldSpaceId)
    if (!newSpaceId) continue
    const transactionType = normalizeTransactionType(row.transactionType)
    const category = coerceIncomeCategory(
      String(row.category ?? ''),
      String(row.item ?? ''),
      transactionType,
    )
    items.push(toExpenseBatchItem(row, newSpaceId, category, transactionType))
  }
  return items
}

/**
 * @description 优先 hooks 批量；首批即 404 时限流逐条 create（兼容旧服务器）。
 */
async function importExpensesFast(
  items: ExpenseBatchItem[],
  onBatchDone: (count: number) => void,
): Promise<void> {
  if (items.length === 0) return

  let insertedViaBatch = 0
  try {
    for (let i = 0; i < items.length; i += EXPENSE_IMPORT_BATCH_SIZE) {
      const chunk = items.slice(i, i + EXPENSE_IMPORT_BATCH_SIZE)
      await postExpensesBatch(chunk)
      insertedViaBatch += chunk.length
      onBatchDone(chunk.length)
    }
    return
  } catch (error) {
    if (!isBatchApiMissing(error)) throw error
    if (insertedViaBatch > 0) {
      throw new Error('批量写入中断：请重启 PocketBase 加载 hooks 后重试')
    }
    // 首批 404：整段落回限流 create
  }

  await mapPool(items, 8, async (item) => {
    const body: Record<string, unknown> = {
      date: item.date,
      time: item.time,
      location: item.location,
      tripName: item.tripName,
      category: item.category,
      item: item.item,
      amount: item.amount,
      currency: item.currency,
      paymentMethod: item.paymentMethod,
      receipt: item.receipt,
      note: item.note,
      transactionType: item.transactionType,
      space: item.spaceId,
      createdBy: String(pb.authStore.record?.id ?? ''),
    }
    if (item.metadata) body.metadata = item.metadata
    await pb.collection('expenses').create(body)
    onBatchDone(1)
  })
}

/**
 * @description 追加恢复：新建账本/行程/账单，旧 ID → 新 ID 映射保关联。
 */
export async function restoreBackupPayload(
  payload: BackupPayload,
  onProgress?: (state: RestoreProgress) => void,
): Promise<void> {
  const userId = String(pb.authStore.record?.id ?? '').trim()
  if (!userId) throw new Error('请先登录后再恢复备份')

  const spaces = payload.spaces.filter(
    (row) => row && String(row.id ?? '').trim() && String(row.name ?? '').trim(),
  )
  const trips = payload.trips.filter(
    (row) => row && String(row.id ?? '').trim() && String(row.name ?? '').trim(),
  )
  const expenses = payload.expenses.filter(
    (row) => row && String(row.spaceId ?? '').trim(),
  )

  const total = spaces.length + trips.length + expenses.length
  let done = 0
  const bump = (n = 1) => {
    done += n
    onProgress?.({ done: Math.min(done, total), total })
  }
  onProgress?.({ done: 0, total })

  const spaceMap = new Map<string, string>()

  // 1) 账本
  for (const space of spaces) {
    const oldId = String(space.id).trim()
    const name = String(space.name).trim() || '恢复的账本'
    const spaceType = space.spaceType === 'daily' ? 'daily' : 'travel'
    const created = await createSpace(userId, name, spaceType)
    spaceMap.set(oldId, created.id)
    bump(1)
  }

  // 2) 行程（数量通常远小于账单，限流并发即可）
  await mapPool(trips, 8, async (trip) => {
    const oldSpaceId = String(trip.spaceId).trim()
    const newSpaceId = spaceMap.get(oldSpaceId)
    if (!newSpaceId) {
      bump(1)
      return
    }
    const name = String(trip.name).trim()
    if (!name) {
      bump(1)
      return
    }
    const body: Record<string, unknown> = {
      name,
      space: newSpaceId,
    }
    if (trip.budget != null && Number(trip.budget) > 0) {
      body.budget = Number(trip.budget)
    }
    if (trip.fxRates && Object.keys(trip.fxRates).length > 0) {
      body.fxRates = trip.fxRates
    }
    await pb.collection('trips').create(body)
    bump(1)
  })

  // 3) 账单：批量 hooks（500/批）
  const batchItems = buildBatchItems(expenses, spaceMap)
  // 跳过无法 remap 的条数也要推进进度，避免进度条卡死
  const skipped = expenses.length - batchItems.length
  if (skipped > 0) bump(skipped)

  await importExpensesFast(batchItems, (count) => bump(count))

  await applyPreferences(payload.preferences)
  onProgress?.({ done: total, total })
}
