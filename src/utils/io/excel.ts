/**
 * @file excel.ts — 账单表格导入导出总入口
 * @description
 * 两套逻辑彻底隔离：
 * - travel → excelTravel（含所属行程、出发地等）
 * - daily  → excelDaily（仅 9 列：日期/时间/收支类型/分类/项目/金额/币种/支付方式/备注）
 * 默认 travel，保证旧调用方行为不变。日常导出区间与超 2 年拦截在页面层完成。
 */
import type { Expense, SpaceType } from '@/types'
import type { NativeWorkbookExportResult } from '@/utils/io/nativeWorkbook'
import {
  downloadDailyImportTemplate,
  exportDailyExpensesToExcel,
  parseDailySpreadsheetFile,
  buildDailyExpensesWorkbookBuffer,
  buildDailyImportTemplateBuffer,
  DAILY_EXPORT_HEADERS,
  type DailySpreadsheetImportResult,
} from '@/utils/io/excelDaily'
import {
  downloadImportTemplate as downloadTravelImportTemplate,
  downloadCsvTemplate as downloadTravelCsvTemplate,
  exportExpensesToExcel as exportTravelExpensesToExcel,
  parseSpreadsheetFile as parseTravelSpreadsheetFile,
  parseCsvImport as parseTravelCsvImport,
  buildExpensesWorkbookBuffer as buildTravelExpensesWorkbookBuffer,
  buildImportTemplateBuffer as buildTravelImportTemplateBuffer,
  EXPORT_HEADERS,
  type SpreadsheetImportResult,
  type CsvImportResult,
} from '@/utils/io/excelTravel'

export type { NativeWorkbookExportResult }
export type { SpreadsheetImportResult, CsvImportResult, DailySpreadsheetImportResult }
export { EXPORT_HEADERS, DAILY_EXPORT_HEADERS }

export {
  downloadDailyImportTemplate,
  exportDailyExpensesToExcel,
  parseDailySpreadsheetFile,
  buildDailyExpensesWorkbookBuffer,
  buildDailyImportTemplateBuffer,
}

/** @description 旅行导入模板（默认；足迹页用） */
export async function downloadImportTemplate(
  spaceType: SpaceType = 'travel',
): Promise<NativeWorkbookExportResult | 'web'> {
  if (spaceType === 'daily') return downloadDailyImportTemplate()
  return downloadTravelImportTemplate()
}

/** @deprecated 请改用 downloadImportTemplate */
export async function downloadCsvTemplate(
  spaceType: SpaceType = 'travel',
): Promise<NativeWorkbookExportResult | 'web'> {
  if (spaceType === 'daily') return downloadDailyImportTemplate()
  return downloadTravelCsvTemplate()
}

/** @description 按账本类型导出；日常无行程列，旅行保留专属列 */
export async function exportExpensesToExcel(
  expenses: Expense[],
  spaceType: SpaceType = 'travel',
): Promise<NativeWorkbookExportResult | 'web'> {
  if (spaceType === 'daily') return exportDailyExpensesToExcel(expenses)
  return exportTravelExpensesToExcel(expenses)
}

/** @deprecated 请改用 exportExpensesToExcel */
export async function exportExpensesToCsv(
  expenses: Expense[],
  spaceType: SpaceType = 'travel',
): Promise<NativeWorkbookExportResult | 'web'> {
  return exportExpensesToExcel(expenses, spaceType)
}

/** @description 按账本类型解析表格 */
export async function parseSpreadsheetFile(
  file: File,
  spaceType: SpaceType = 'travel',
): Promise<SpreadsheetImportResult | DailySpreadsheetImportResult> {
  if (spaceType === 'daily') return parseDailySpreadsheetFile(file)
  return parseTravelSpreadsheetFile(file)
}

/** @deprecated CSV 文本导入；日常请用 parseSpreadsheetFile(..., 'daily') */
export function parseCsvImport(csvText: string): SpreadsheetImportResult {
  return parseTravelCsvImport(csvText)
}

/** @description 本地脚本：默认旅行工作簿 */
export function buildExpensesWorkbookBuffer(expenses: Expense[]): ArrayBuffer {
  return buildTravelExpensesWorkbookBuffer(expenses)
}

/** @description 本地脚本：默认旅行导入模板 */
export function buildImportTemplateBuffer(): ArrayBuffer {
  return buildTravelImportTemplateBuffer()
}
