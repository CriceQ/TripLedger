/**
 * @file 基准币种汇率折算（纯计算，不碰数据库）
 * @description
 * 汇率含义：1 单位外币 = rate 单位基准币。
 * 缺汇率时无法折算，展示层自行决定是否隐藏提示。
 */
import { currencyLabel, type CurrencyDisplayMode } from '@/utils/currencyDisplay'

/**
 * @description 清洗汇率表；非法项丢弃。
 */
export function normalizeFxRates(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const code = key.trim().toUpperCase()
    if (!code) continue
    const n = typeof value === 'number' ? value : Number(value)
    if (!Number.isFinite(n) || n <= 0) continue
    out[code] = n
  }
  return out
}

/**
 * @description 取「1 fromCurrency = ? baseCurrency」的汇率；同币种为 1。
 */
export function rateToBase(
  fromCurrency: string,
  baseCurrency: string,
  rates: Record<string, number>,
): number | null {
  const from = fromCurrency.trim().toUpperCase() || 'CNY'
  const base = baseCurrency.trim().toUpperCase() || 'CNY'
  if (from === base) return 1
  const rate = rates[from]
  if (rate == null || !Number.isFinite(rate) || rate <= 0) return null
  return rate
}

/**
 * @description 金额折算到基准币；缺汇率返回 null。
 */
export function convertToBase(
  amount: number,
  currency: string,
  baseCurrency: string,
  rates: Record<string, number>,
): number | null {
  const rate = rateToBase(currency, baseCurrency, rates)
  if (rate == null || !Number.isFinite(amount)) return null
  return amount * rate
}

/**
 * @description 多笔账单合计折算；任一分币种缺汇率则返回 null（避免虚报）。
 */
export function sumToBase(
  rows: readonly { amount: number; currency: string }[],
  baseCurrency: string,
  rates: Record<string, number>,
): number | null {
  if (rows.length === 0) return 0
  let total = 0
  for (const row of rows) {
    const converted = convertToBase(row.amount, row.currency, baseCurrency, rates)
    if (converted == null) return null
    total += converted
  }
  return total
}

/**
 * @description 列表/卡片用的极淡折算文案，如 `≈ 148.80 CNY`。
 */
export function formatBaseApprox(
  amountInBase: number,
  baseCurrency: string,
  mode: CurrencyDisplayMode,
): string {
  const text = amountInBase.toFixed(2)
  const label = currencyLabel(baseCurrency, mode)
  if (mode === 'symbol') return `≈ ${label}${text}`
  return `≈ ${text} ${label}`
}
