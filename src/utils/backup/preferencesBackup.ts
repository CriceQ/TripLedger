/**
 * @file 备份 · 本地偏好读写
 */
import { pb } from '@/api/pocketbase'
import {
  loadBaseCurrency,
  loadCurrencyDisplayMode,
  loadDefaultChartType,
  loadDefaultCurrency,
  loadExchangeRates,
  loadExpenseSortPref,
  loadHapticsEnabled,
  loadProtectMyExpenses,
  loadSettlementEnabled,
  loadCustomQuickTags,
  loadTripCardStyle,
  loadTripSortPref,
  saveBaseCurrency,
  saveCurrencyDisplayMode,
  saveCustomQuickTags,
  saveDefaultChartType,
  saveDefaultCurrency,
  saveExchangeRates,
  saveExpenseSortPref,
  saveHapticsEnabled,
  saveProtectMyExpenses,
  saveSettlementEnabled,
  saveTripCardStyle,
  saveTripSortPref,
  type CurrencyDisplayMode,
  type ExpenseSortBy,
  type SummaryChartType,
  type TripCardStyle,
  type TripSortBy,
} from '@/lib/storage'
import type { BackupPreferences } from '@/utils/backup/types'

/** @description 采集当前设备偏好快照 */
export function collectPreferences(): BackupPreferences {
  return {
    defaultCurrency: loadDefaultCurrency(),
    baseCurrency: loadBaseCurrency(),
    currencyDisplayMode: loadCurrencyDisplayMode(),
    settlementEnabled: loadSettlementEnabled(),
    hapticsEnabled: loadHapticsEnabled(),
    defaultChartType: loadDefaultChartType(),
    expenseSortPref: loadExpenseSortPref(),
    tripSortPref: loadTripSortPref(),
    protectMyExpenses: loadProtectMyExpenses(),
    exchangeRates: loadExchangeRates(),
    customQuickTags: Object.fromEntries(
      Object.entries(loadCustomQuickTags()).filter(
        (entry): entry is [string, string[]] => Array.isArray(entry[1]),
      ),
    ),
    tripCardStyle: loadTripCardStyle(),
  }
}

/**
 * @description 写回偏好；保护开关同步到 PB users（失败不阻断整体恢复）。
 */
export async function applyPreferences(
  prefs: BackupPreferences | undefined,
): Promise<void> {
  if (!prefs || typeof prefs !== 'object') return

  if (prefs.defaultCurrency) saveDefaultCurrency(prefs.defaultCurrency)
  if (prefs.baseCurrency) saveBaseCurrency(prefs.baseCurrency)
  if (prefs.currencyDisplayMode) {
    saveCurrencyDisplayMode(prefs.currencyDisplayMode as CurrencyDisplayMode)
  }
  if (typeof prefs.settlementEnabled === 'boolean') {
    saveSettlementEnabled(prefs.settlementEnabled)
  }
  if (typeof prefs.hapticsEnabled === 'boolean') {
    saveHapticsEnabled(prefs.hapticsEnabled)
  }
  if (prefs.defaultChartType) {
    saveDefaultChartType(prefs.defaultChartType as SummaryChartType)
  }
  if (prefs.expenseSortPref) {
    saveExpenseSortPref(prefs.expenseSortPref as ExpenseSortBy)
  }
  if (prefs.tripSortPref) {
    saveTripSortPref(prefs.tripSortPref as TripSortBy)
  }
  if (prefs.exchangeRates && typeof prefs.exchangeRates === 'object') {
    saveExchangeRates(prefs.exchangeRates)
  }
  if (prefs.customQuickTags && typeof prefs.customQuickTags === 'object') {
    saveCustomQuickTags(prefs.customQuickTags)
  }
  if (prefs.tripCardStyle === 'stamp' || prefs.tripCardStyle === 'postcard') {
    saveTripCardStyle(prefs.tripCardStyle as TripCardStyle)
  }

  if (typeof prefs.protectMyExpenses === 'boolean') {
    saveProtectMyExpenses(prefs.protectMyExpenses)
    const uid = String(pb.authStore.record?.id ?? '').trim()
    if (uid) {
      try {
        await pb.collection('users').update(uid, {
          protectMyExpenses: prefs.protectMyExpenses,
        })
        await pb.collection('users').authRefresh()
      } catch {
        /* 云端同步失败时本地已写入 */
      }
    }
  }
}
