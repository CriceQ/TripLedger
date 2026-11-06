/**
 * @file 全局汇率拉取（open.er-api.com）+ 当日缓存
 * @description
 * API 返回「1 基准币 = N 外币」；本地存「1 外币 = N 基准币」便于折算。
 * 失败时保留旧缓存；无缓存则由设置页手动填。
 */
import { CURRENCIES } from '@/types'
import {
  loadBaseCurrency,
  loadExchangeRates,
  loadExchangeRatesMeta,
  saveExchangeRates,
  saveExchangeRatesMeta,
} from '@/lib/storage'

const API_BASE = 'https://open.er-api.com/v6/latest'

export type EnsureRatesResult =
  | { ok: true; fromCache: boolean }
  | { ok: false; error: string; hasCache: boolean }

/** 本地日历日 YYYY-MM-DD */
export function todayKey(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * @description 格式化展示用汇率数字（去掉多余尾零）。
 */
export function formatRateDisplay(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return ''
  if (rate >= 1) return rate.toFixed(4).replace(/\.?0+$/, '')
  const text = rate.toFixed(6).replace(/\.?0+$/, '')
  return text || String(rate)
}

let inFlight: Promise<EnsureRatesResult> | null = null

/**
 * @description 确保全局汇率可用：同日同基准币优先缓存；否则请求公开 API。
 * @param force 为 true 时忽略当日缓存强制刷新
 */
export async function ensureGlobalExchangeRates(
  force = false,
): Promise<EnsureRatesResult> {
  if (inFlight && !force) return inFlight

  const run = (async (): Promise<EnsureRatesResult> => {
    const base = loadBaseCurrency().trim().toUpperCase() || 'CNY'
    const meta = loadExchangeRatesMeta()
    const cached = loadExchangeRates()
    const hasCache = Object.keys(cached).length > 0

    if (
      !force &&
      meta.day === todayKey() &&
      meta.base === base &&
      hasCache
    ) {
      return { ok: true, fromCache: true }
    }

    try {
      const url = `${API_BASE}/${encodeURIComponent(base)}`
      const res = await fetch(url, { method: 'GET' })
      if (!res.ok) {
        return {
          ok: false,
          error: `汇率服务异常（${res.status}）`,
          hasCache,
        }
      }
      const data = (await res.json()) as {
        result?: string
        rates?: Record<string, number>
      }
      if (data.result && data.result !== 'success') {
        return { ok: false, error: '汇率服务返回失败', hasCache }
      }
      const rawRates = data.rates
      if (!rawRates || typeof rawRates !== 'object') {
        return { ok: false, error: '未返回有效汇率', hasCache }
      }

      /** 1 外币 = N 基准币 */
      const inverted: Record<string, number> = {}
      for (const code of CURRENCIES) {
        if (code === base) continue
        const unitsPerBase = rawRates[code]
        if (
          unitsPerBase == null ||
          !Number.isFinite(unitsPerBase) ||
          unitsPerBase <= 0
        ) {
          continue
        }
        inverted[code] = 1 / unitsPerBase
      }

      if (Object.keys(inverted).length === 0) {
        return { ok: false, error: '未解析到可用汇率', hasCache }
      }

      saveExchangeRates(inverted)
      saveExchangeRatesMeta({ day: todayKey(), base })
      return { ok: true, fromCache: false }
    } catch {
      return {
        ok: false,
        error: '网络异常，已保留上次汇率；也可在设置里手动填写',
        hasCache,
      }
    }
  })()

  inFlight = run
  try {
    return await run
  } finally {
    if (inFlight === run) inFlight = null
  }
}
