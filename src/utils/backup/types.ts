/**
 * @file 完整备份 JSON 契约
 * @description 自托管一键导出/恢复；version 变更时需同步校验与迁移。
 */

/** 当前备份格式版本 */
export const BACKUP_VERSION = '1.0'

export type BackupSpace = {
  id: string
  name: string
  spaceType: 'travel' | 'daily'
}

export type BackupTrip = {
  id: string
  spaceId: string
  name: string
  budget: number | null
  fxRates: Record<string, number>
}

export type BackupExpense = {
  id: string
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

/** 本地偏好（部分权威在 PB users，导入时双写） */
export type BackupPreferences = {
  defaultCurrency?: string
  baseCurrency?: string
  currencyDisplayMode?: string
  settlementEnabled?: boolean
  hapticsEnabled?: boolean
  defaultChartType?: string
  expenseSortPref?: string
  tripSortPref?: string
  protectMyExpenses?: boolean
  exchangeRates?: Record<string, number>
  /** 全局自定义快捷标签 */
  customQuickTags?: Record<string, string[]>
  tripCardStyle?: string
}

export type BackupPayload = {
  version: string
  exportDate: string
  /** 产品标识，便于日后识别 */
  app?: string
  spaces: BackupSpace[]
  trips: BackupTrip[]
  expenses: BackupExpense[]
  preferences?: BackupPreferences
}
