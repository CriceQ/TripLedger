/**
 * @file excel.ts — 账单表格导入与导出
 * @description
 * 用 SheetJS 写出 xlsx、生成导入模板，并把 xlsx/csv 解析回账单草稿。
 * 日期、时间在导出时强制成文本，避免 Excel 显示成 #####；导入时再把 Excel 日期序列号还原成字符串。
 * 交通/住宿专属列读写 metadata；旧表缺这些列时仍可导入。
 * 浏览器走直接下载，Capacitor 原生壳走系统分享。
 */
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import * as XLSX from 'xlsx'
import { composeItemFromMetadata } from '@/lib/expenseMetadata'
import { tripNameFor } from '@/storage'
import { CATEGORIES } from '@/types'
import type { Category, Expense } from '@/types'

/** 导出与导入模板的列顺序。改顺序会同时影响模板和写出的表。 */
export const EXPORT_HEADERS = [
  '日期',
  '时间',
  '所属行程',
  '类别',
  '项目/说明',
  '出发地',
  '目的地',
  '航班/车次',
  '酒店名称',
  '金额',
  '币种',
  '支付方式',
  '备注',
] as const

/**
 * 表头文案 → 字段名。比 EXPORT_HEADERS 多「城市/地点」「票据/凭证」：
 * 导出不再写这两列，但旧表导入时仍然认，避免用户拿历史文件导入时整列被丢掉。
 * 「项目/说明」在模板里用斜杠。手写表常写成「项目-说明」或全角符号，
 * 对不上时这一列会被当成没有，每笔项目都落成「未命名」。
 * 专属列映射到 metadata 内部 key（origin / destination / transportNo / lodgingName）。
 */
const HEADER_FIELDS = {
  日期: 'date',
  时间: 'time',
  '城市/地点': 'location',
  所属行程: 'tripName',
  类别: 'category',
  '项目/说明': 'item',
  出发地: 'origin',
  目的地: 'destination',
  '航班/车次': 'transportNo',
  酒店名称: 'lodgingName',
  金额: 'amount',
  币种: 'currency',
  支付方式: 'paymentMethod',
  '票据/凭证': 'receipt',
  备注: 'note',
} as const

type FieldName = (typeof HEADER_FIELDS)[keyof typeof HEADER_FIELDS]

const EMPTY_COLUMN_INDEX: Record<FieldName, number> = {
  date: -1,
  time: -1,
  location: -1,
  tripName: -1,
  category: -1,
  item: -1,
  origin: -1,
  destination: -1,
  transportNo: -1,
  lodgingName: -1,
  amount: -1,
  currency: -1,
  paymentMethod: -1,
  receipt: -1,
  note: -1,
}

function headerField(value: string): FieldName | undefined {
  // 去掉零宽字符和中间空格。全角斜杠、各种横线先收成半角，再把横线当成斜杠去对模板表头。
  const compact = value
    .replace(/\u200b/g, '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/\uFF0F/g, '/')
    .replace(/[\uFF0D\u2013\u2014\u2212]/g, '-')
  const direct = HEADER_FIELDS[compact as keyof typeof HEADER_FIELDS]
  if (direct) return direct
  return HEADER_FIELDS[compact.replaceAll('-', '/') as keyof typeof HEADER_FIELDS]
}

type ExportRow = {
  日期: string
  时间: string
  所属行程: string
  类别: string
  '项目/说明': string
  出发地: string
  目的地: string
  '航班/车次': string
  酒店名称: string
  金额: number
  币种: string
  支付方式: string
  备注: string
}

function todayLocal(): string {
  const now = new Date()
  // getMonth() 从 0 起算，文件名里的月份要 +1，并用两位补零，和账单日期的 YYYY-MM-DD 对齐。
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value)
}

function cellAt(row: string[], columnIndex: Record<FieldName, number>, field: FieldName): string {
  const index = columnIndex[field]
  if (index < 0) return ''
  return row[index] ?? ''
}

/**
 * @description 按类别从行里组装 metadata；无关列忽略。旧表缺专属列时得到 undefined。
 */
function metadataFromImportRow(
  category: Category,
  columnIndex: Record<FieldName, number>,
  row: string[],
): Record<string, string> | undefined {
  if (category === '交通') {
    const origin = cellAt(row, columnIndex, 'origin').trim()
    const destination = cellAt(row, columnIndex, 'destination').trim()
    const transportNo = cellAt(row, columnIndex, 'transportNo').trim()
    const metadata: Record<string, string> = {}
    if (origin) metadata.origin = origin
    if (destination) metadata.destination = destination
    if (transportNo) metadata.transportNo = transportNo
    return Object.keys(metadata).length > 0 ? metadata : undefined
  }
  if (category === '住宿') {
    const lodgingName = cellAt(row, columnIndex, 'lodgingName').trim()
    return lodgingName ? { lodgingName } : undefined
  }
  return undefined
}

function sortExpensesForExport(expenses: Expense[]): Expense[] {
  // 先按行程名（中文排序），同一行程再按日期、时间。复制一份再排，不改调用方手里的数组。
  return [...expenses].sort((a, b) => {
    const tripCompare = (a.tripName || '').localeCompare(b.tripName || '', 'zh')
    if (tripCompare !== 0) return tripCompare
    if (a.date !== b.date) return a.date < b.date ? -1 : 1
    return (a.time || '').localeCompare(b.time || '')
  })
}

function toExportRows(expenses: Expense[]): ExportRow[] {
  return sortExpensesForExport(expenses).map((expense) => {
    const meta = expense.metadata ?? {}
    const isTransport = expense.category === '交通'
    const isLodging = expense.category === '住宿'
    return {
      日期: expense.date || '',
      时间: expense.time || '',
      所属行程: expense.tripName || '',
      类别: expense.category || '',
      '项目/说明': expense.item || '',
      出发地: isTransport ? String(meta.origin ?? '') : '',
      目的地: isTransport ? String(meta.destination ?? '') : '',
      '航班/车次': isTransport ? String(meta.transportNo ?? '') : '',
      酒店名称: isLodging ? String(meta.lodgingName ?? '') : '',
      金额: expense.amount,
      // 缺币种时导出写成 CNY，和记账默认币种一致，避免空单元格在来回导入后变成另一种币。
      币种: expense.currency || 'CNY',
      支付方式: expense.paymentMethod || '',
      备注: expense.note || '',
    }
  })
}

function displayWidth(value: string): number {
  let width = 0
  for (const char of value) {
    // Excel 的列宽单位大约是「半角字符数」。CJK 统一表意文字（含扩展 A）和兼容汉字约占两个半角，只数字符个数会把中文列表头裁掉。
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
    // +2 留出单元格边距；最短 8、最长 40，避免备注把整张表撑得要横向翻很远。
    return { wch: Math.min(Math.max(max + 2, 8), 40) }
  })
}

function sanitizeFilePart(value: string): string {
  // Windows 文件名不能含 \ / : * ? " < > |。空结果换成「未命名」，否则文件名会缺一段。
  return value.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '').trim() || '未命名'
}

function exportTripLabel(expenses: Expense[]): string {
  const trips = [...new Set(expenses.map((item) => item.tripName.trim()).filter(Boolean))]
  if (trips.length === 1) return sanitizeFilePart(trips[0])
  // 没有行程名、或混了多趟时，不用任意一条的名字当文件名，免得用户以为只导出了那一趟。
  if (trips.length === 0) return '未命名行程'
  return '全部行程'
}

/** 模板里的示例行：一行交通、一行住宿，方便用户对照专属列怎么填。 */
function templateSampleRows(): ExportRow[] {
  return [
    {
      日期: '2026-04-01',
      时间: '09:30',
      所属行程: '示例行程',
      类别: '交通',
      '项目/说明': '北京 - 上海',
      出发地: '北京',
      目的地: '上海',
      '航班/车次': 'G123',
      酒店名称: '',
      金额: 553,
      币种: 'CNY',
      支付方式: '支付宝',
      备注: '',
    },
    {
      日期: '2026-04-01',
      时间: '18:00',
      所属行程: '示例行程',
      类别: '住宿',
      '项目/说明': '全季酒店（人民广场）',
      出发地: '',
      目的地: '',
      '航班/车次': '',
      酒店名称: '全季酒店（人民广场）',
      金额: 468,
      币种: 'CNY',
      支付方式: '微信',
      备注: '含早',
    },
  ]
}

function buildWorkbook(rows: ExportRow[], sheetName = '账单'): XLSX.WorkBook {
  const ws = XLSX.utils.json_to_sheet(rows, { header: [...EXPORT_HEADERS] })
  ws['!cols'] = autoFitCols(rows)
  // 日期、时间两列强制为文本，否则 Excel 会按日期解析，列不够宽时显示成 #####，也可能被时区改掉一天。
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')
  for (let row = range.s.r + 1; row <= range.e.r; row += 1) {
    // 0、1 列对应 EXPORT_HEADERS 的「日期」「时间」，表头行（第 0 行）保持原样。
    for (const col of [0, 1]) {
      const address = XLSX.utils.encode_cell({ r: row, c: col })
      const cell = ws[address]
      if (!cell) continue
      cell.t = 's'
      cell.v = String(cell.v ?? '')
      // '@' 是 Excel 的文本数字格式，阻止再次被自动转换成日期。
      cell.z = '@'
    }
  }
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
  return wb
}

async function shareWorkbookNative(
  wb: XLSX.WorkBook,
  filename: string,
  labels: { title: string; dialogTitle: string } = {
    title: '导出账单',
    dialogTitle: '导出 Excel',
  },
) {
  const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }) as string
  // 原生壳没有浏览器下载。先写到缓存目录再唤起系统分享；缓存是临时文件，不进用户文档库。
  const written = await Filesystem.writeFile({
    path: filename,
    data: base64,
    directory: Directory.Cache,
  })
  await Share.share({
    title: labels.title,
    text: filename,
    url: written.uri,
    dialogTitle: labels.dialogTitle,
  })
}

/**
 * @description 下载带表头与示例行的 xlsx 导入模板。
 * 浏览器直接下载；Capacitor 原生改为系统分享（WebView 里 XLSX.writeFile 不会真正落盘）。
 */
export async function downloadImportTemplate(): Promise<void> {
  const filename = '拾旅_导入模板.xlsx'
  const wb = buildWorkbook(templateSampleRows(), '导入模板')

  if (Capacitor.isNativePlatform()) {
    await shareWorkbookNative(wb, filename, {
      title: '导入模板',
      dialogTitle: '保存导入模板',
    })
    return
  }

  XLSX.writeFile(wb, filename)
}

/**
 * @deprecated 请改用 downloadImportTemplate。保留此导出名，避免旧调用方编译失败。
 * @description 历史的「下载 CSV 模板」入口，实际现在下载的是 xlsx 导入模板。
 */
export async function downloadCsvTemplate(): Promise<void> {
  return downloadImportTemplate()
}

/**
 * @description 把账单导出为 xlsx。浏览器直接下载；Capacitor 原生平台改为系统分享。
 * @param expenses 要导出的账单。会先按行程、日期、时间排序。
 * @returns 导出完成即 resolve。没有可导出的账单时 reject，错误信息为「没有可导出的账单」。
 */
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

/**
 * @deprecated 请改用 exportExpensesToExcel。保留此导出名，避免旧调用方编译失败。
 * @description 历史的 CSV 导出入口，实际导成 xlsx。
 * @param expenses 要导出的账单，含义与 exportExpensesToExcel 相同。
 * @returns 与 exportExpensesToExcel 相同。
 */
export async function exportExpensesToCsv(expenses: Expense[]): Promise<void> {
  return exportExpensesToExcel(expenses)
}

/** 导入结果：可直接补 id 后入库的草稿，以及因缺必填项被跳过的行数。 */
export type SpreadsheetImportResult = {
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

function rowsFromSheetMatrix(matrix: unknown[][]): SpreadsheetImportResult {
  if (matrix.length === 0) return { drafts: [], skipped: 0 }

  const headerRow = (matrix[0] ?? []).map((value) => String(value ?? ''))
  // -1 表示该列不存在。读取时看下标，缺列不会串到旁边的列（旧模板向下兼容）。
  const columnIndex: Record<FieldName, number> = { ...EMPTY_COLUMN_INDEX }

  headerRow.forEach((header, index) => {
    const field = headerField(header)
    if (field) columnIndex[field] = index
  })

  const drafts: Omit<
    Expense,
    | 'id'
    | 'createdById'
    | 'createdByName'
    | 'createdByProtectMyExpenses'
    | 'created'
    | 'updated'
    | 'isPending'
  >[] = []
  let skipped = 0

  for (const raw of matrix.slice(1)) {
    const row = (raw ?? []).map((value) => String(value ?? '').trim())
    // 全空行是表尾空行，不算「跳过」，否则模板里的空白会把 skipped 撑得很大。
    if (row.every((value) => value === '')) continue

    const date = cellAt(row, columnIndex, 'date')
    const tripRaw = cellAt(row, columnIndex, 'tripName')
    const categoryRaw = cellAt(row, columnIndex, 'category')
    const amountRaw = cellAt(row, columnIndex, 'amount')
    const amount = Number(amountRaw)

    // 日期、行程、类别、正数金额都是必填。缺任何一项整行跳过，不拿残缺数据入库。
    if (!date || !tripRaw || !categoryRaw || !amountRaw || !Number.isFinite(amount) || amount <= 0) {
      skipped += 1
      continue
    }

    // 类别写错时落到「其他」，保留这行金额，而不是因为一个词不在白名单就整行丢弃。
    const category: Category = isCategory(categoryRaw) ? categoryRaw : '其他'
    const location = cellAt(row, columnIndex, 'location')
    const metadata = metadataFromImportRow(category, columnIndex, row)
    const itemRaw = cellAt(row, columnIndex, 'item').trim()
    // 专属分类若未填「项目/说明」，用 metadata 拼标题，和表单提交逻辑一致。
    const composed = composeItemFromMetadata(category, metadata)
    const item = itemRaw || composed || '未命名'

    drafts.push({
      date,
      time: cellAt(row, columnIndex, 'time'),
      location,
      tripName: tripNameFor({ date, location, tripName: tripRaw }),
      category,
      item,
      amount,
      currency: cellAt(row, columnIndex, 'currency').trim() || 'CNY',
      paymentMethod: cellAt(row, columnIndex, 'paymentMethod'),
      receipt: cellAt(row, columnIndex, 'receipt'),
      note: cellAt(row, columnIndex, 'note'),
      ...(metadata ? { metadata } : {}),
    })
  }

  return { drafts, skipped }
}

function excelSerialToDateString(value: number): string {
  const parsed = XLSX.SSF.parse_date_code(value)
  // 解析不了就保留原数字的字符串，不把单元格弄丢。不用 JS Date，免得本地时区把日期拨到前一天。
  if (!parsed) return String(value)
  const month = String(parsed.m).padStart(2, '0')
  const day = String(parsed.d).padStart(2, '0')
  return `${parsed.y}-${month}-${day}`
}

/**
 * @description 把表格里的时间收成 HH:mm。
 * 兼容：Excel 序列号小数、中文冒号「12：55」、H:mm、HH:mm:ss、带空格。
 */
function normalizeTimeCell(value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value)
    if (!parsed) return ''
    return `${String(parsed.H).padStart(2, '0')}:${String(parsed.M).padStart(2, '0')}`
  }
  // 全角冒号、点号分隔、前后空白 → 半角 HH:mm
  const raw = String(value)
    .trim()
    .replace(/\uFF1A/g, ':') // ：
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

function normalizeSheetMatrix(matrix: unknown[][]): unknown[][] {
  if (matrix.length === 0) return matrix
  const headers = (matrix[0] ?? []).map((value) => String(value ?? ''))
  const dateCol = headers.findIndex((header) => headerField(header) === 'date')
  const timeCol = headers.findIndex((header) => headerField(header) === 'time')

  return matrix.map((row, rowIndex) => {
    if (rowIndex === 0 || !row) return row
    const next = [...row]
    // raw:true 时日期是 Excel 序列号（从 1899-12-30 起的天数），要还原成 YYYY-MM-DD 才能过后面的字符串校验。
    if (dateCol >= 0 && typeof next[dateCol] === 'number') {
      next[dateCol] = excelSerialToDateString(next[dateCol] as number)
    }
    if (timeCol >= 0) {
      next[timeCol] = normalizeTimeCell(next[timeCol])
    }
    return next
  })
}

/**
 * @description 解析用户选择的表格文件（xlsx/xls/csv 等 SheetJS 能读的格式）为账单草稿。
 * @param file 本地文件。只读第一张工作表。
 * @returns 草稿与跳过行数。文件没有工作表时两者都为空/0。
 */
export async function parseSpreadsheetFile(file: File): Promise<SpreadsheetImportResult> {
  const buffer = await file.arrayBuffer()
  // cellDates 关闭：打开的话会得到带时区的 Date，跨时区可能把日期拨到前一天。保持序列号，交给 normalizeSheetMatrix 还原。
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return { drafts: [], skipped: 0 }
  const sheet = workbook.Sheets[sheetName]
  const matrix = normalizeSheetMatrix(
    XLSX.utils.sheet_to_json<(string | number)[]>(sheet, {
      header: 1,
      defval: '',
      // raw 保留数字（日期序列号），不要先被格式化成带本地化的字符串。
      raw: true,
    }),
  )
  return rowsFromSheetMatrix(matrix)
}

/**
 * @deprecated 文件导入请改用 parseSpreadsheetFile。本函数保留给「已经是文本的 CSV」。
 * @description 把 CSV 文本解析成账单草稿。值按文本读取，不再走 Excel 序列号还原。
 * @param csvText 完整的 CSV 文本。
 * @returns 草稿与跳过行数。解析不到工作表时两者都为空/0。
 */
export function parseCsvImport(csvText: string): SpreadsheetImportResult {
  const workbook = XLSX.read(csvText, { type: 'string' })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return { drafts: [], skipped: 0 }
  const sheet = workbook.Sheets[sheetName]
  const matrix = XLSX.utils.sheet_to_json<(string | number)[]>(sheet, {
    header: 1,
    defval: '',
    // CSV 里日期本来就是文本，raw:false 让单元格以格式化后的字符串出现，避免被当成序列号。
    raw: false,
  })
  return rowsFromSheetMatrix(matrix)
}

/** 与 SpreadsheetImportResult 相同，保留旧类型名给仍从 csv.ts 引入的调用方。 */
export type CsvImportResult = SpreadsheetImportResult

function workbookToArrayBuffer(wb: XLSX.WorkBook): ArrayBuffer {
  // SheetJS 在不同环境下可能返回 Uint8Array / number[] / ArrayBuffer，统一收成 ArrayBuffer。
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

/**
 * @description 仅供本地脚本校验：把账单写成 xlsx ArrayBuffer（不触发下载/分享）。
 */
export function buildExpensesWorkbookBuffer(expenses: Expense[]): ArrayBuffer {
  const rows = toExportRows(sortExpensesForExport(expenses))
  return workbookToArrayBuffer(buildWorkbook(rows))
}

/**
 * @description 仅供本地脚本校验：生成带示例行的导入模板 ArrayBuffer。
 */
export function buildImportTemplateBuffer(): ArrayBuffer {
  return workbookToArrayBuffer(buildWorkbook(templateSampleRows(), '导入模板'))
}
