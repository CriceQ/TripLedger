/**
 * @file 币种展示：国际代码 / 货币符号
 * @description
 * 仅两种模式，不做中文后缀。JPY/HKD 使用带前缀符号，避免与 ¥、$ 混淆。
 */
import { CURRENCIES } from '@/types'

/** 防歧义货币符号表（白名单币种） */
export const currencySymbols = {
  CNY: '¥',
  USD: '$',
  EUR: '€',
  JPY: 'JP¥',
  HKD: 'HK$',
} as const

export type CurrencyCode = keyof typeof currencySymbols
export type CurrencyDisplayMode = 'code' | 'symbol'

const CODE_SET = new Set<string>(CURRENCIES)

/**
 * @description 归一化为国际代码；历史数据里的 `¥` 视为 CNY。
 */
export function normalizeCurrencyCode(currency: string): string {
  const raw = currency.trim()
  if (!raw || raw === '¥') return 'CNY'
  return raw.toUpperCase()
}

/**
 * @description 按偏好返回币种标签：代码（CNY）或符号（¥ / JP¥ / HK$…）。
 * 未收录币种在符号模式下仍回退为代码，避免空白。
 */
export function currencyLabel(
  currency: string,
  mode: CurrencyDisplayMode,
): string {
  const code = normalizeCurrencyCode(currency)
  if (mode === 'code') return code
  if (code in currencySymbols) {
    return currencySymbols[code as CurrencyCode]
  }
  return code
}

/**
 * @description 金额 + 币种一体文案。
 * code：`2157.33 CNY`；symbol：`¥2157.33`（符号紧贴金额）。
 */
export function formatAmountWithCurrency(
  amount: number,
  currency: string,
  mode: CurrencyDisplayMode,
): string {
  const text = (Number.isFinite(amount) ? amount : 0).toFixed(2)
  const label = currencyLabel(currency, mode)
  if (mode === 'symbol') return `${label}${text}`
  return `${text} ${label}`
}

/**
 * @description 紧凑金额：≥1亿用「亿」、≥1万用「万」，避免环心等窄位被省略号截断。
 * code：`138.19万 CNY`；symbol：`¥138.19万`
 */
export function formatCompactAmountWithCurrency(
  amount: number,
  currency: string,
  mode: CurrencyDisplayMode,
): string {
  const n = Number.isFinite(amount) ? amount : 0
  const abs = Math.abs(n)
  const sign = n < 0 ? '-' : ''
  let body: string
  if (abs >= 100_000_000) {
    body = `${sign}${(abs / 100_000_000).toFixed(2)}亿`
  } else if (abs >= 10_000) {
    body = `${sign}${(abs / 10_000).toFixed(2)}万`
  } else {
    body = `${sign}${abs.toFixed(2)}`
  }
  const label = currencyLabel(currency, mode)
  if (mode === 'symbol') return `${label}${body}`
  return `${body} ${label}`
}

/** 是否为白名单币种代码（含已归一化） */
export function isKnownCurrencyCode(currency: string): boolean {
  return CODE_SET.has(normalizeCurrencyCode(currency))
}
