import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import * as XLSX from 'xlsx'
import { tripNameFor } from './storage'
import { CATEGORIES } from './types'
import type { Category, Expense } from './types'

export const EXPORT_HEADERS = [
  '日期',
  '时间',
  '所属行程',
  '类别',
  '项目/说明',
  '金额',
  '币种',
  '支付方式',
  '备注',
] as const

const HEADER_FIELDS = {
  日期: 'date',
  时间: 'time',
  '城市/地点': 'location',
  所属行程: 'tripName',
  类别: 'category',
  '项目/说明': 'item',
  金额: 'amount',
  币种: 'currency',
  支付方式: 'paymentMethod',
  '票据/凭证': 'receipt',
  备注: 'note',
} as const

type FieldName = (typeof HEADER_FIELDS)[keyof typeof HEADER_FIELDS]

type ExportRow = {
  日期: string
  时间: string
  所属行程: string
  类别: string
  '项目/说明': string
  金额: number
  币种: string
  支付方式: string
  备注: string
}

function todayLocal(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value)
}

function sortExpensesForExport(expenses: Expense[]): Expense[] {
  return [...expenses].sort((a, b) => {
    const tripCompare = (a.tripName || '').localeCompare(b.tripName || '', 'zh')
    if (tripCompare !== 0) return tripCompare
    if (a.date !== b.date) return a.date < b.date ? -1 : 1
    return (a.time || '').localeCompare(b.time || '')
  })
}

function toExportRows(expenses: Expense[]): ExportRow[] {
  return sortExpensesForExport(expenses).map((expense) => ({
    日期: expense.date || '',
    时间: expense.time || '',
    所属行程: expense.tripName || '',
    类别: expense.category || '',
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

function autoFitCols(rows: ExportRow[]): XLSX.ColInfo[] {
  const keys = EXPORT_HEADERS as unknown as (keyof ExportRow)[]
  return keys.map((key) => {
    let max = displayWidth(String(key))
    for (const row of rows) {
      max = Math.max(max, displayWidth(String(row[key] ?? '')))
    }
    return { wch: Math.min(Math.max(max + 2, 8), 40) }
  })
}

function sanitizeFilePart(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '').trim() || '未命名'
}

function exportTripLabel(expenses: Expense[]): string {
  const trips = [...new Set(expenses.map((item) => item.tripName.trim()).filter(Boolean))]
  if (trips.length === 1) return sanitizeFilePart(trips[0])
  if (trips.length === 0) return '未命名行程'
  return '全部行程'
}

function buildWorkbook(rows: ExportRow[]): XLSX.WorkBook {
  const ws = XLSX.utils.json_to_sheet(rows, { header: [...EXPORT_HEADERS] })
  ws['!cols'] = autoFitCols(rows)
  // Force date/time columns as text so Excel won't show #####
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
  XLSX.utils.book_append_sheet(wb, ws, '账单')
  return wb
}

async function shareWorkbookNative(wb: XLSX.WorkBook, filename: string) {
  const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }) as string
  const written = await Filesystem.writeFile({
    path: filename,
    data: base64,
    directory: Directory.Cache,
  })
  await Share.share({
    title: '导出账单',
    text: filename,
    url: written.uri,
    dialogTitle: '导出 Excel',
  })
}

export function downloadImportTemplate(): void {
  const ws = XLSX.utils.aoa_to_sheet([[...EXPORT_HEADERS]])
  ws['!cols'] = EXPORT_HEADERS.map((header) => ({
    wch: Math.min(Math.max(displayWidth(header) + 2, 10), 24),
  }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '导入模板')
  XLSX.writeFile(wb, '拾旅_导入模板.xlsx')
}

/** @deprecated use downloadImportTemplate */
export function downloadCsvTemplate(): void {
  downloadImportTemplate()
}

export async function exportExpensesToExcel(expenses: Expense[]): Promise<void> {
  const sorted = sortExpensesForExport(expenses)
  console.log('准备导出的数据:', sorted)
  if (sorted.length === 0) {
    throw new Error('没有可导出的账单')
  }

  const rows = toExportRows(sorted)
  const wb = buildWorkbook(rows)
  const filename = `拾旅_${exportTripLabel(sorted)}_${todayLocal()}.xlsx`

  if (Capacitor.isNativePlatform()) {
    await shareWorkbookNative(wb, filename)
    return
  }

  XLSX.writeFile(wb, filename)
}

/** @deprecated use exportExpensesToExcel */
export async function exportExpensesToCsv(expenses: Expense[]): Promise<void> {
  return exportExpensesToExcel(expenses)
}

export type SpreadsheetImportResult = {
  drafts: Omit<Expense, 'id' | 'createdById' | 'createdByName' | 'created' | 'isPending'>[]
  skipped: number
}

function rowsFromSheetMatrix(matrix: unknown[][]): SpreadsheetImportResult {
  if (matrix.length === 0) return { drafts: [], skipped: 0 }

  const headerRow = (matrix[0] ?? []).map((value) => String(value ?? '').trim())
  const columnIndex: Record<FieldName, number> = {
    date: -1,
    time: -1,
    location: -1,
    tripName: -1,
    category: -1,
    item: -1,
    amount: -1,
    currency: -1,
    paymentMethod: -1,
    receipt: -1,
    note: -1,
  }

  headerRow.forEach((header, index) => {
    const field = HEADER_FIELDS[header as keyof typeof HEADER_FIELDS]
    if (field) columnIndex[field] = index
  })

  const drafts: Omit<
    Expense,
    'id' | 'createdById' | 'createdByName' | 'created' | 'isPending'
  >[] = []
  let skipped = 0

  for (const raw of matrix.slice(1)) {
    const row = (raw ?? []).map((value) => String(value ?? '').trim())
    if (row.every((value) => value === '')) continue

    const date = columnIndex.date >= 0 ? row[columnIndex.date] ?? '' : ''
    const tripRaw = columnIndex.tripName >= 0 ? row[columnIndex.tripName] ?? '' : ''
    const categoryRaw = columnIndex.category >= 0 ? row[columnIndex.category] ?? '' : ''
    const amountRaw = columnIndex.amount >= 0 ? row[columnIndex.amount] ?? '' : ''
    const amount = Number(amountRaw)

    if (!date || !tripRaw || !categoryRaw || !amountRaw || !Number.isFinite(amount) || amount <= 0) {
      skipped += 1
      continue
    }

    const category: Category = isCategory(categoryRaw) ? categoryRaw : '其他'
    const location = columnIndex.location >= 0 ? row[columnIndex.location] ?? '' : ''
    drafts.push({
      date,
      time: columnIndex.time >= 0 ? row[columnIndex.time] ?? '' : '',
      location,
      tripName: tripNameFor({ date, location, tripName: tripRaw }),
      category,
      item: (columnIndex.item >= 0 ? row[columnIndex.item] ?? '' : '').trim() || '未命名',
      amount,
      currency: (columnIndex.currency >= 0 ? row[columnIndex.currency] ?? '' : '').trim() || 'CNY',
      paymentMethod: columnIndex.paymentMethod >= 0 ? row[columnIndex.paymentMethod] ?? '' : '',
      receipt: columnIndex.receipt >= 0 ? row[columnIndex.receipt] ?? '' : '',
      note: columnIndex.note >= 0 ? row[columnIndex.note] ?? '' : '',
    })
  }

  return { drafts, skipped }
}

function excelSerialToDateString(value: number): string {
  const parsed = XLSX.SSF.parse_date_code(value)
  if (!parsed) return String(value)
  const month = String(parsed.m).padStart(2, '0')
  const day = String(parsed.d).padStart(2, '0')
  return `${parsed.y}-${month}-${day}`
}

function normalizeSheetMatrix(matrix: unknown[][]): unknown[][] {
  if (matrix.length === 0) return matrix
  const headers = (matrix[0] ?? []).map((value) => String(value ?? '').trim())
  const dateCol = headers.findIndex((header) => header === '日期')
  const timeCol = headers.findIndex((header) => header === '时间')

  return matrix.map((row, rowIndex) => {
    if (rowIndex === 0 || !row) return row
    const next = [...row]
    if (dateCol >= 0 && typeof next[dateCol] === 'number') {
      next[dateCol] = excelSerialToDateString(next[dateCol] as number)
    }
    if (timeCol >= 0 && typeof next[timeCol] === 'number') {
      const parsed = XLSX.SSF.parse_date_code(next[timeCol] as number)
      if (parsed) {
        const hour = String(parsed.H).padStart(2, '0')
        const minute = String(parsed.M).padStart(2, '0')
        next[timeCol] = `${hour}:${minute}`
      }
    }
    return next
  })
}

export async function parseSpreadsheetFile(file: File): Promise<SpreadsheetImportResult> {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return { drafts: [], skipped: 0 }
  const sheet = workbook.Sheets[sheetName]
  const matrix = normalizeSheetMatrix(
    XLSX.utils.sheet_to_json<(string | number)[]>(sheet, {
      header: 1,
      defval: '',
      raw: true,
    }),
  )
  return rowsFromSheetMatrix(matrix)
}

/** @deprecated use parseSpreadsheetFile for files; kept for text CSV */
export function parseCsvImport(csvText: string): SpreadsheetImportResult {
  const workbook = XLSX.read(csvText, { type: 'string' })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return { drafts: [], skipped: 0 }
  const sheet = workbook.Sheets[sheetName]
  const matrix = XLSX.utils.sheet_to_json<(string | number)[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  })
  return rowsFromSheetMatrix(matrix)
}

export type CsvImportResult = SpreadsheetImportResult
