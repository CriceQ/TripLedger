/**
 * @file 自定义金额数字键盘按键规则（纯函数）
 */
export type AmountPadKey =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '.'
  | 'backspace'

const MAX_INTEGER_DIGITS = 10
const MAX_DECIMAL_DIGITS = 2

/**
 * @description 将一枚按键应用到当前金额字符串；非法输入原样返回
 */
export function applyAmountPadKey(current: string, key: AmountPadKey): string {
  const value = String(current ?? '').replace(/,/g, '').trim()

  if (key === 'backspace') {
    return value.slice(0, -1)
  }

  if (key === '.') {
    if (value.includes('.')) return value
    return value ? `${value}.` : '0.'
  }

  if (value.includes('.')) {
    const [intPart, decPart = ''] = value.split('.')
    if (decPart.length >= MAX_DECIMAL_DIGITS) return value
    return `${intPart}.${decPart}${key}`
  }

  if (value === '0') return key
  if (value.replace(/^0+/, '').length >= MAX_INTEGER_DIGITS) return value
  return `${value}${key}`
}
