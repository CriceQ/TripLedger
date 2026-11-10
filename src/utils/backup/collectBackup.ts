/**
 * @file 组装完整备份 Payload（高速版）
 * @description
 * - 账单：getList + batch 1000，无 expand，按页回报进度
 * - 多账本：Promise.all 全并发，禁止串行 for-await
 * - 组装：仅 map 字段，无 find；JSON.stringify 交给调用方（可走 Worker）
 */
import type { RecordModel } from 'pocketbase'
import { pb } from '@/api/pocketbase'
import { listUserSpaces } from '@/api/spaces'
import { normalizeFxRates } from '@/utils/fx'
import { normalizeTripBudget } from '@/api/trips'
import { collectPreferences } from '@/utils/backup/preferencesBackup'
import {
  BACKUP_VERSION,
  type BackupExpense,
  type BackupPayload,
  type BackupSpace,
  type BackupTrip,
} from '@/utils/backup/types'

/** 备份专用大批次：尽量减少往返次数 */
const BACKUP_BATCH = 1000

/** 备份字段白名单：只要可恢复数据，不要 expand / 系统噪声 */
const EXPENSE_BACKUP_FIELDS =
  'id,space,date,time,location,tripName,category,item,amount,currency,paymentMethod,receipt,note,transactionType,metadata'

const TRIP_BACKUP_FIELDS = 'id,space,name,budget,fxRates'

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

/** @description 生成备份文件名 TripLedger-Backup-YYYY-MM-DD.json */
export function backupFilename(date = new Date()): string {
  return `TripLedger-Backup-${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}.json`
}

export type BackupCollectProgress = {
  /** 已拉取账单条数 */
  loaded: number
  /** 预计总账单条数（未知时为 0） */
  total: number
  /** 阶段文案 */
  phase: 'counting' | 'fetching' | 'done'
}

function escapeFilter(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
}

function mapExpenseRecord(record: RecordModel, spaceId: string): BackupExpense {
  const meta = record.metadata
  const metadata =
    meta && typeof meta === 'object' && !Array.isArray(meta)
      ? (meta as Record<string, string>)
      : undefined
  return {
    id: String(record.id ?? ''),
    spaceId,
    date: String(record.date ?? ''),
    time: String(record.time ?? ''),
    location: String(record.location ?? ''),
    tripName: String(record.tripName ?? ''),
    category: String(record.category ?? ''),
    item: String(record.item ?? ''),
    amount: Number(record.amount) || 0,
    currency: String(record.currency ?? 'CNY') || 'CNY',
    paymentMethod: String(record.paymentMethod ?? ''),
    receipt: String(record.receipt ?? ''),
    note: String(record.note ?? ''),
    transactionType: String(record.transactionType ?? 'expense') || 'expense',
    ...(metadata && Object.keys(metadata).length > 0 ? { metadata } : {}),
  }
}

function mapTripRecord(record: RecordModel, spaceId: string): BackupTrip | null {
  const id = String(record.id ?? '').trim()
  const name = String(record.name ?? '').trim()
  if (!id || !name) return null
  return {
    id,
    spaceId,
    name,
    budget: normalizeTripBudget(record.budget),
    fxRates: normalizeFxRates(record.fxRates),
  }
}

/**
 * @description 单账本账单：手动分页 batch=1000，无 expand；每页回调进度。
 */
async function fetchSpaceExpensesPaged(
  spaceId: string,
  onPage: (pageCount: number, pageTotal: number) => void,
): Promise<BackupExpense[]> {
  const sid = spaceId.trim()
  if (!sid) return []
  const filter = `space = "${escapeFilter(sid)}"`
  const rows: BackupExpense[] = []
  let page = 1
  let totalPages = 1

  while (page <= totalPages) {
    let result
    try {
      result = await pb.collection('expenses').getList(page, BACKUP_BATCH, {
        filter,
        sort: '-date,-time',
        fields: EXPENSE_BACKUP_FIELDS,
        // 每页独立 key，避免同 key 误伤；autoCancellation 虽已关，仍隔离更稳
        requestKey: `backup-exp:${sid}:${page}`,
      })
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error ?? '')
      throw new Error(
        msg.includes('abort') || msg.includes('timeout') || msg.includes('Failed to fetch')
          ? '数据拉取失败：网络超时'
          : `数据拉取失败：${msg || '网络超时'}`,
      )
    }

    totalPages = Math.max(1, result.totalPages || 1)
    for (const record of result.items) {
      rows.push(mapExpenseRecord(record, sid))
    }
    onPage(result.items.length, result.totalItems)
    if (result.items.length === 0) break
    page += 1
  }

  return rows
}

/**
 * @description 单账本行程：一次 getFullList(batch=1000)，无 expand。
 */
async function fetchSpaceTrips(spaceId: string): Promise<BackupTrip[]> {
  const sid = spaceId.trim()
  if (!sid) return []
  try {
    const records = await pb.collection('trips').getFullList({
      filter: `space = "${escapeFilter(sid)}"`,
      sort: 'name',
      batch: BACKUP_BATCH,
      fields: TRIP_BACKUP_FIELDS,
      requestKey: `backup-trips:${sid}`,
    })
    return records
      .map((record) => mapTripRecord(record, sid))
      .filter((row): row is BackupTrip => Boolean(row))
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error ?? '')
    throw new Error(
      msg.includes('abort') || msg.includes('timeout') || msg.includes('Failed to fetch')
        ? '数据拉取失败：网络超时'
        : `数据拉取失败：${msg || '网络超时'}`,
    )
  }
}

/**
 * @description 拉取当前用户可见的全部账本 / 行程 / 账单 + 偏好（带批次进度）。
 */
export async function buildBackupPayload(
  onProgress?: (state: BackupCollectProgress) => void,
): Promise<BackupPayload> {
  const userId = String(pb.authStore.record?.id ?? '').trim()
  if (!userId) throw new Error('请先登录后再导出备份')

  onProgress?.({ loaded: 0, total: 0, phase: 'counting' })

  let spaces
  try {
    spaces = await listUserSpaces(userId)
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error ?? '')
    throw new Error(`数据拉取失败：${msg || '网络超时'}`)
  }

  const spaceRows: BackupSpace[] = spaces.map((space) => ({
    id: space.id,
    name: space.name,
    spaceType: space.spaceType === 'daily' ? 'daily' : 'travel',
  }))

  // 先并发取各账本 totalItems，用于进度分母（各 1 次轻量请求）
  let grandTotal = 0
  try {
    const counts = await Promise.all(
      spaces.map(async (space) => {
        const page = await pb.collection('expenses').getList(1, 1, {
          filter: `space = "${escapeFilter(space.id)}"`,
          fields: 'id',
          requestKey: `backup-count:${space.id}`,
        })
        return page.totalItems
      }),
    )
    grandTotal = counts.reduce((sum, n) => sum + n, 0)
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error ?? '')
    throw new Error(`数据拉取失败：${msg || '网络超时'}`)
  }

  onProgress?.({ loaded: 0, total: grandTotal, phase: 'fetching' })

  // 共享进度计数（多账本并发累加）
  let loaded = 0
  const bump = (delta: number) => {
    loaded += delta
    onProgress?.({
      loaded: Math.min(loaded, grandTotal || loaded),
      total: grandTotal || loaded,
      phase: 'fetching',
    })
  }

  // 全账本并发：每本并行拉行程 + 分页账单
  const perSpace = await Promise.all(
    spaces.map(async (space) => {
      const [trips, expenses] = await Promise.all([
        fetchSpaceTrips(space.id),
        fetchSpaceExpensesPaged(space.id, (pageCount) => {
          bump(pageCount)
        }),
      ])
      return { trips, expenses }
    }),
  )

  const trips = perSpace.flatMap((chunk) => chunk.trips)
  const expenses = perSpace.flatMap((chunk) => chunk.expenses)

  onProgress?.({
    loaded: expenses.length,
    total: Math.max(grandTotal, expenses.length),
    phase: 'done',
  })

  return {
    version: BACKUP_VERSION,
    exportDate: new Date().toISOString(),
    app: 'TripLedger',
    spaces: spaceRows,
    trips,
    expenses,
    preferences: collectPreferences(),
  }
}
