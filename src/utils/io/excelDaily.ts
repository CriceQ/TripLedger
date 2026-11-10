/**
 * @file excelDaily.ts — 日常账本表格导入与导出
 * @description
 * 全局流水口径：含收支类型，不含行程/起终点。与旅行账本（excelTravel）彻底隔离。
 */
import { Capacitor } from '@capacitor/core'
import * as XLSX from '@e965/xlsx'
import type { Category, Expense, TransactionType } from '@/types'
import { isKnownCategory } from '@/types'
import { DAILY_LEDGER_TRIP_NAME } from '@/utils/dailyLedger'
import {
  exportWorkbookOnNative,
  type NativeWorkbookExportResult,
} from '@/utils/io/nativeWorkbook'

export type { NativeWorkbookExportResult }

/** 日常导出 / 导入模板表头（严格 9 列） */
export const DAILY_EXPORT_HEADERS = [
  '日期',
  '时间',
  '收支类型',
  '分类',
  '项目/说明',
  '金额',
  '币种',
  '支付方式',
  '备注',
] as const

const DAILY_HEADER_FIELDS = {
  日期: 'date',
  时间: 'time',
  收支类型: 'transactionType',
  分类: 'category',
  类别: 'category', // 兼容误用旅行表头「类别」
  '项目/说明': 'item',
  金额: 'amount',
  币种: 'currency',
  支付方式: 'paymentMethod',
  备注: 'note',
} as const

type DailyFieldName = (typeof DAILY_HEADER_FIELDS)[keyof typeof DAILY_HEADER_FIELDS]

const EMPTY_DAILY_COLUMN_INDEX: Record<DailyFieldName, number> = {
  date: -1,
  time: -1,
  transactionType: -1,
  category: -1,
  item: -1,
  amount: -1,
  currency: -1,
  paymentMethod: -1,
  note: -1,
}

type DailyExportRow = {
  日期: string
  时间: string
  收支类型: string
  分类: string
  '项目/说明': string
  金额: number
  币种: string
  支付方式: string
  备注: string
}

/** 导入结果（与旅行共用形状，便于 mutations 入库） */
export type DailySpreadsheetImportResult = {
  drafts: Omit<
    Expense,
    | 'id'
    | 'createdById'
    | 'createdByName'
    | 'createdByProtectMyExpenses'
    | 'created'
    | 'updated'
    | 'isPending'
  >[]
  skipped: number
}

function todayLocal(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function dailyHeaderField(value: string): DailyFieldName | undefined {
  const compact = value
    .replace(/\u200b/g, '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/\uFF0F/g, '/')
    .replace(/[\uFF0D\u2013\u2014\u2212]/g, '-')
  const direct = DAILY_HEADER_FIELDS[compact as keyof typeof DAILY_HEADER_FIELDS]
  if (direct) return direct
  return DAILY_HEADER_FIELDS[
    compact.replaceAll('-', '/') as keyof typeof DAILY_HEADER_FIELDS
  ]
}

function cellAt(
  row: string[],
  columnIndex: Record<DailyFieldName, number>,
  field: DailyFieldName,
): string {
  const index = columnIndex[field]
  if (index < 0) return ''
  return row[index] ?? ''
}

/** @description 校验 YYYY-MM-DD 且为真实日历日 */
function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return (
    date.getFullYear() === y &&
    date.getMonth() === m - 1 &&
    date.getDate() === d
  )
}

/** @description 「收入」→ income；其余（含空、支出）→ expense */
function parseTransactionTypeLabel(raw: string): TransactionType {
  const compact = raw.replace(/\s+/g, '')
  if (compact === '收入' || compact.toLowerCase() === 'income') return 'income'
  return 'expense'
}

function transactionTypeLabel(type: TransactionType | undefined): string {
  return type === 'income' ? '收入' : '支出'
}

function sortDailyForExport(expenses: Expense[]): Expense[] {
  return [...expenses].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1
    return (a.time || '').localeCompare(b.time || '')
  })
}

function toDailyExportRows(expenses: Expense[]): DailyExportRow[] {
  return sortDailyForExport(expenses).map((expense) => ({
    日期: expense.date || '',
    时间: expense.time || '',
    收支类型: transactionTypeLabel(expense.transactionType),
    分类: expense.category || '',
    '项目/说明': expense.item || '',
    金额: expense.amount,
    币种: expense.currency || 'CNY',
    支付方式: expense.paymentMethod || '',
    备注: expense.note || '',
  }))
}

function displayWidth(value: string): number {
  let width = 0
  for (const char of value) {
    width += /[\u3400-\u9FFF\uF900-\uFAFF]/.test(char) ? 2 : 1
  }
  return width
}

function autoFitCols(rows: DailyExportRow[]): XLSX.ColInfo[] {
  const keys = DAILY_EXPORT_HEADERS as unknown as (keyof DailyExportRow)[]
  return keys.map((key) => {
    let max = displayWidth(String(key))
    for (const row of rows) {
      max = Math.max(max, displayWidth(String(row[key] ?? '')))
    }
    return { wch: Math.min(Math.max(max + 2, 8), 40) }
  })
}

/** 模板示例：一行支出 + 一行收入 */
function dailyTemplateSampleRows(): DailyExportRow[] {
  return [
    {
      日期: '2026-11-01',
      时间: '12:30',
      收支类型: '支出',
      分类: '餐饮',
      '项目/说明': '午饭',
      金额: 38,
      币种: 'CNY',
      支付方式: '支付宝',
      备注: '',
    },
    {
      日期: '2026-11-05',
      时间: '09:00',
      收支类型: '收入',
      分类: '工资',
      '项目/说明': '工资',
      金额: 8000,
      币种: 'CNY',
      支付方式: '',
      备注: '月薪',
    },
  ]
}

function buildDailyWorkbook(
  rows: DailyExportRow[],
  sheetName = '日常账单',
): XLSX.WorkBook {
  const ws = XLSX.utils.json_to_sheet(rows, {
    header: [...DAILY_EXPORT_HEADERS],
  })
  ws['!cols'] = autoFitCols(rows)
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')
  for (let row = range.s.r + 1; row <= range.e.r; row += 1) {
    for (const col of [0, 1]) {
      const address = XLSX.utils.encode_cell({ r: row, c: col })
      const cell = ws[address]
      if (!cell) continue
      cell.t = 's'
      cell.v = String(cell.v ?? '')
      cell.z = '@'
    }
  }
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
  return wb
}

function excelSerialToDateString(value: number): string {
  const parsed = XLSX.SSF.parse_date_code(value)
  if (!parsed) return String(value)
  const month = String(parsed.m).padStart(2, '0')
  const day = String(parsed.d).padStart(2, '0')
  return `${parsed.y}-${month}-${day}`
}

function normalizeTimeCell(value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value)
    if (!parsed) return ''
    return `${String(parsed.H).padStart(2, '0')}:${String(parsed.M).padStart(2, '0')}`
  }
  const raw = String(value)
    .trim()
    .replace(/\uFF1A/g, ':')
    .replace(/[．.]/g, ':')
    .replace(/\s+/g, '')
  const match = /^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/.exec(raw)
  if (!match) return ''
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return ''
  if (hour > 23 || minute > 59) return ''
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function normalizeDailySheetMatrix(matrix: unknown[][]): unknown[][] {
  if (matrix.length === 0) return matrix
  const headers = (matrix[0] ?? []).map((value) => String(value ?? ''))
  const dateCol = headers.findIndex(
    (header) => dailyHeaderField(header) === 'date',
  )
  const timeCol = headers.findIndex(
    (header) => dailyHeaderField(header) === 'time',
  )
  return matrix.map((row, rowIndex) => {
    if (rowIndex === 0 || !row) return row
    const next = [...row]
    if (dateCol >= 0 && typeof next[dateCol] === 'number') {
      next[dateCol] = excelSerialToDateString(next[dateCol] as number)
    }
    if (timeCol >= 0) {
      next[timeCol] = normalizeTimeCell(next[timeCol])
    }
    return next
  })
}

function rowsFromDailySheetMatrix(matrix: unknown[][]): DailySpreadsheetImportResult {
  if (matrix.length === 0) return { drafts: [], skipped: 0 }

  const headerRow = (matrix[0] ?? []).map((value) => String(value ?? ''))
  const columnIndex: Record<DailyFieldName, number> = {
    ...EMPTY_DAILY_COLUMN_INDEX,
  }
  headerRow.forEach((header, index) => {
    const field = dailyHeaderField(header)
    if (field) columnIndex[field] = index
  })

  // 日常模板必须能识别日期 / 分类 / 金额；缺核心列则整表无有效数据
  if (
    columnIndex.date < 0 ||
    columnIndex.category < 0 ||
    columnIndex.amount < 0
  ) {
    return { drafts: [], skipped: 0 }
  }

  const drafts: DailySpreadsheetImportResult['drafts'] = []
  let skipped = 0

  for (const raw of matrix.slice(1)) {
    const row = (raw ?? []).map((value) => String(value ?? '').trim())
    if (row.every((value) => value === '')) continue

    const date = cellAt(row, columnIndex, 'date')
    const categoryRaw = cellAt(row, columnIndex, 'category')
    const amountRaw = cellAt(row, columnIndex, 'amount')
    const amount = Number(amountRaw)
    const tx = parseTransactionTypeLabel(
      cellAt(row, columnIndex, 'transactionType'),
    )

    if (
      !isValidIsoDate(date) ||
      !categoryRaw ||
      !amountRaw ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      skipped += 1
      continue
    }

    const category: Category = isKnownCategory(categoryRaw)
      ? categoryRaw
      : '其他'
    const itemRaw = cellAt(row, columnIndex, 'item').trim()

    drafts.push({
      date,
      time: cellAt(row, columnIndex, 'time'),
      location: '',
      // 日常一律挂隐藏占位行程，绝不从表格读/建行程
      tripName: DAILY_LEDGER_TRIP_NAME,
      category,
      item: itemRaw || '未命名',
      amount,
      currency: cellAt(row, columnIndex, 'currency').trim() || 'CNY',
      paymentMethod: cellAt(row, columnIndex, 'paymentMethod'),
      receipt: '',
      note: cellAt(row, columnIndex, 'note'),
      transactionType: tx,
    })
  }

  return { drafts, skipped }
}

function workbookToArrayBuffer(wb: XLSX.WorkBook): ArrayBuffer {
  const raw = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as
    | Uint8Array
    | number[]
    | ArrayBuffer
  if (raw instanceof ArrayBuffer) return raw
  const bytes =
    raw instanceof Uint8Array ? raw : Uint8Array.from(raw as number[])
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

/** @description 下载日常导入模板（9 列表头 + 收支示例） */
export async function downloadDailyImportTemplate(): Promise<
  NativeWorkbookExportResult | 'web'
> {
  const filename = '拾旅_日常导入模板.xlsx'
  const wb = buildDailyWorkbook(dailyTemplateSampleRows(), '日常导入模板')
  if (Capacitor.isNativePlatform()) {
    return exportWorkbookOnNative(wb, filename, {
      title: '日常导入模板',
      dialogTitle: '保存日常导入模板',
    })
  }
  XLSX.writeFile(wb, filename)
  return 'web'
}

/** @description 日常账单导出为 xlsx（无行程字段） */
export async function exportDailyExpensesToExcel(
  expenses: Expense[],
): Promise<NativeWorkbookExportResult | 'web'> {
  const sorted = sortDailyForExport(expenses)
  if (sorted.length === 0) {
    throw new Error('没有可导出的账单')
  }
  const rows = toDailyExportRows(sorted)
  const wb = buildDailyWorkbook(rows)
  const filename = `拾旅_日常流水_${todayLocal()}.xlsx`
  if (Capacitor.isNativePlatform()) {
    return exportWorkbookOnNative(wb, filename)
  }
  XLSX.writeFile(wb, filename)
  return 'web'
}

/** @description 解析日常表格；不创建/匹配行程 */
export async function parseDailySpreadsheetFile(
  file: File,
): Promise<DailySpreadsheetImportResult> {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return { drafts: [], skipped: 0 }
  const sheet = workbook.Sheets[sheetName]
  const matrix = normalizeDailySheetMatrix(
    XLSX.utils.sheet_to_json<(string | number)[]>(sheet, {
      header: 1,
      defval: '',
      raw: true,
    }),
  )
  return rowsFromDailySheetMatrix(matrix)
}

/** @description 本地脚本校验用 */
export function buildDailyExpensesWorkbookBuffer(expenses: Expense[]): ArrayBuffer {
  const rows = toDailyExportRows(sortDailyForExport(expenses))
  return workbookToArrayBuffer(buildDailyWorkbook(rows))
}

/** @description 本地脚本校验用 */
export function buildDailyImportTemplateBuffer(): ArrayBuffer {
  return workbookToArrayBuffer(
    buildDailyWorkbook(dailyTemplateSampleRows(), '日常导入模板'),
  )
}
