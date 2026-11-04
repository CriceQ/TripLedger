/**
 * @file csv.ts — 表格能力的兼容再导出
 * @description
 * 兼容旧的 import 路径。真正的表格导入、导出逻辑在 excel.ts，这里只转发，避免已有调用方改路径。
 * 各函数的参数与返回值说明见 excel.ts。
 */
export {
  downloadCsvTemplate,
  downloadImportTemplate,
  exportExpensesToCsv,
  exportExpensesToExcel,
  parseCsvImport,
  parseSpreadsheetFile,
  type CsvImportResult,
  type SpreadsheetImportResult,
} from './excel'
