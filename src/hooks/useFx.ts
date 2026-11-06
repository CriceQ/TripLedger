/**
 * @file 基准币种与全局汇率订阅
 * @description App 启动 / 记账页打开时确保当日汇率；设置页可强制刷新或手改。
 */
import { useEffect, useSyncExternalStore } from 'react'
import {
  loadBaseCurrency,
  loadExchangeRates,
  loadExchangeRatesMeta,
  subscribeFx,
} from '@/lib/storage'
import { ensureGlobalExchangeRates } from '@/utils/fetchExchangeRate'

/**
 * @description 当前基准币种（折算目标）。
 */
export function useBaseCurrency(): string {
  return useSyncExternalStore(subscribeFx, loadBaseCurrency, () => 'CNY')
}

/**
 * @description 当前全局汇率表：1 外币 = N 基准币。
 */
export function useExchangeRates(): Record<string, number> {
  return useSyncExternalStore(subscribeFx, loadExchangeRates, () => ({}))
}

/**
 * @description 汇率缓存元信息（拉取日 / 基准币）。
 */
export function useExchangeRatesMeta(): { day: string; base: string } {
  return useSyncExternalStore(
    subscribeFx,
    loadExchangeRatesMeta,
    () => ({ day: '', base: '' }),
  )
}

/**
 * @description 挂载时静默确保全局汇率（同日缓存则跳过网络）。
 */
export function useEnsureExchangeRates(): void {
  useEffect(() => {
    void ensureGlobalExchangeRates(false)
  }, [])
}
