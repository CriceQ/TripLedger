/** Compatibility re-exports — spreadsheet logic lives in excel.ts */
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
