/**
 * @file 账单修改记录（expense_logs）
 * @description
 * create / update 审计写入与列表读取。details 形如
 * `{ amount: { from: 98, to: 100 }, note: { from: '', to: 'xx' } }`。
 */
import type { RecordModel } from 'pocketbase'
import { pb } from '@/api/pocketbase'
import type { ExpenseDraft } from '@/api/expenses'

export type ExpenseLogAction = 'create' | 'update'

export type ExpenseLogChange = {
  from: unknown
  to: unknown
}

export type ExpenseLogDetails = Record<string, ExpenseLogChange>

export type ExpenseLog = {
  id: string
  expenseId: string
  action: ExpenseLogAction
  userId: string
  userName: string
  details: ExpenseLogDetails
  created: string
}

/** 参与比对、写入 details 的业务字段（中文标签用于 UI） */
export const EXPENSE_LOG_FIELD_LABELS: Record<string, string> = {
  amount: '金额',
  note: '备注',
  item: '内容',
  category: '分类',
  date: '日期',
  time: '时间',
  location: '地点',
  tripName: '行程',
  currency: '币种',
  paymentMethod: '支付方式',
  receipt: '票据',
  metadata: '扩展信息',
}

const TRACKED_KEYS = Object.keys(EXPENSE_LOG_FIELD_LABELS) as (keyof ExpenseDraft)[]

function userDisplayName(record: RecordModel): { id: string; name: string } {
  const expanded = record.expand?.user as RecordModel | undefined
  const raw = record.user
  const id =
    (typeof expanded === 'object' && expanded ? String(expanded.id ?? '') : '') ||
    (typeof raw === 'string' ? raw : '') ||
    ''
  const name =
    String(expanded?.name ?? '').trim() ||
    String(expanded?.email ?? '')
      .split('@')[0]
      ?.trim() ||
    '成员'
  return { id: id.trim(), name }
}

function parseDetails(raw: unknown): ExpenseLogDetails {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: ExpenseLogDetails = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue
    const row = value as { from?: unknown; to?: unknown }
    if (!('from' in row) && !('to' in row)) continue
    out[key] = { from: row.from, to: row.to }
  }
  return out
}

export function toExpenseLog(record: RecordModel): ExpenseLog {
  const user = userDisplayName(record)
  const actionRaw = String(record.action ?? '').trim()
  const action: ExpenseLogAction = actionRaw === 'update' ? 'update' : 'create'
  const expenseRaw = record.expense
  const expenseId =
    typeof expenseRaw === 'string'
      ? expenseRaw
      : typeof expenseRaw === 'object' && expenseRaw && 'id' in expenseRaw
        ? String((expenseRaw as { id: string }).id)
        : ''
  return {
    id: record.id,
    expenseId,
    action,
    userId: user.id,
    userName: user.name,
    details: parseDetails(record.details),
    created: String(record.created ?? '').trim(),
  }
}

function normalizeComparable(key: string, value: unknown): unknown {
  if (key === 'amount') return Number(value) || 0
  if (key === 'metadata') {
    if (!value || typeof value !== 'object') return {}
    const entries = Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => [k, String(v ?? '').trim()] as const)
      .filter(([, v]) => v)
      .sort(([a], [b]) => a.localeCompare(b))
    return Object.fromEntries(entries)
  }
  return String(value ?? '').trim()
}

function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a === 'object' || typeof b === 'object') {
    return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
  }
  return a === b
}

/**
 * @description 比对旧记录与新草稿，产出 details；无变化返回 null
 */
export function diffExpenseChanges(
  before: Partial<Record<string, unknown>> | RecordModel,
  after: ExpenseDraft,
): ExpenseLogDetails | null {
  const details: ExpenseLogDetails = {}
  for (const key of TRACKED_KEYS) {
    const from = normalizeComparable(key, before[key as string])
    const to = normalizeComparable(key, after[key])
    if (!sameValue(from, to)) {
      details[key] = { from, to }
    }
  }
  return Object.keys(details).length > 0 ? details : null
}

/**
 * @description 写入一条审计日志；失败只打 warn，不阻断账单主流程
 */
export async function appendExpenseLog(input: {
  expenseId: string
  action: ExpenseLogAction
  details?: ExpenseLogDetails | null
}): Promise<void> {
  const expenseId = input.expenseId.trim()
  const userId = String(pb.authStore.record?.id ?? '').trim()
  if (!expenseId || !userId) return
  try {
    await pb.collection('expense_logs').create({
      expense: expenseId,
      action: input.action,
      user: userId,
      details: input.details && Object.keys(input.details).length > 0 ? input.details : {},
    })
  } catch (error) {
    console.warn('[expense_logs] append failed', error)
  }
}

/**
 * @description 某笔账单的修改记录，按时间倒序
 */
export async function fetchExpenseLogs(expenseId: string): Promise<ExpenseLog[]> {
  const id = expenseId.trim()
  if (!id) return []
  const records = await pb.collection('expense_logs').getFullList({
    filter: `expense = "${id}"`,
    sort: '-created',
    expand: 'user',
    fields: '*,expand.user.id,expand.user.name,expand.user.email',
    requestKey: `expense_logs:${id}`,
  })
  return records.map(toExpenseLog)
}

/** Diff 列表优先展示顺序：金额 / 内容 / 分类靠前 */
const CHANGE_PRIORITY = ['amount', 'item', 'category'] as const

export type ExpenseLogChangeRow = {
  key: string
  label: string
  fromText: string
  toText: string
  fromEmpty: boolean
  toEmpty: boolean
}

function formatChangeValue(key: string, value: unknown): string {
  if (key === 'metadata') {
    if (!value || typeof value !== 'object') return '空'
    const text = Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${k}:${v}`)
      .join('，')
    return text || '空'
  }
  if (value === null || value === undefined || value === '') return '空'
  return String(value)
}

function isEmptyDisplay(text: string): boolean {
  return text === '空'
}

/**
 * @description 把 details JSON 转成有序列表行（金额/内容/分类优先），供 Diff UI 渲染
 */
export function listExpenseLogChanges(details: ExpenseLogDetails): ExpenseLogChangeRow[] {
  const entries = Object.entries(details)
  entries.sort(([a], [b]) => {
    const ia = CHANGE_PRIORITY.indexOf(a as (typeof CHANGE_PRIORITY)[number])
    const ib = CHANGE_PRIORITY.indexOf(b as (typeof CHANGE_PRIORITY)[number])
    const pa = ia === -1 ? CHANGE_PRIORITY.length : ia
    const pb = ib === -1 ? CHANGE_PRIORITY.length : ib
    if (pa !== pb) return pa - pb
    return a.localeCompare(b)
  })
  return entries.map(([key, change]) => {
    const fromText = formatChangeValue(key, change.from)
    const toText = formatChangeValue(key, change.to)
    return {
      key,
      label: EXPENSE_LOG_FIELD_LABELS[key] || key,
      fromText,
      toText,
      fromEmpty: isEmptyDisplay(fromText),
      toEmpty: isEmptyDisplay(toText),
    }
  })
}

/**
 * @description 日志时间：`YYYY-MM-DD HH:mm`
 */
export function formatExpenseLogTime(isoString: string): string {
  const raw = isoString.trim()
  if (!raw) return ''
  const date = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return raw
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const h = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${d} ${h}:${min}`
}
