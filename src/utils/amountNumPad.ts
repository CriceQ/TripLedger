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
  | '+'
  | '-'
  | '×'
  | '÷'
  | '='

const OPERATORS = ['+', '-', '×', '÷'] as const
const MAX_INTEGER_DIGITS = 10
const MAX_DECIMAL_DIGITS = 2

function isOperator(key: string): key is '+' | '-' | '×' | '÷' {
  return (OPERATORS as readonly string[]).includes(key)
}

function splitTail(value: string): { head: string; tail: string } {
  const idx = Math.max(
    value.lastIndexOf('+'),
    value.lastIndexOf('-'),
    value.lastIndexOf('×'),
    value.lastIndexOf('÷'),
  )
  if (idx < 0) return { head: '', tail: value }
  return { head: value.slice(0, idx + 1), tail: value.slice(idx + 1) }
}

/** @description 只改当前这一截数字，运算符左边不动 */
function applyOperandKey(tail: string, key: '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.'): string {
  if (key === '.') {
    if (tail.includes('.')) return tail
    return tail ? `${tail}.` : '0.'
  }
  if (tail.includes('.')) {
    const [intPart, decPart = ''] = tail.split('.')
    if (decPart.length >= MAX_DECIMAL_DIGITS) return tail
    return `${intPart}.${decPart}${key}`
  }
  if (tail === '0') return key
  if (tail.replace(/^0+/, '').length >= MAX_INTEGER_DIGITS) return tail
  return `${tail}${key}`
}

function appendOperator(value: string, op: '+' | '-' | '×' | '÷'): string {
  let next = value
  if (next.endsWith('.')) next = next.slice(0, -1)
  if (!next) return value
  if (isOperator(next.slice(-1))) return `${next.slice(0, -1)}${op}`
  return `${next}${op}`
}

/**
 * @description 从左到右先乘除、后加减。除以 0 或式子不完整时返回 null。
 */
export function evaluateAmountExpression(current: string): number | null {
  const expr = String(current ?? '')
    .replace(/,/g, '')
    .trim()
    .replace(/[+\-×÷]$/, '')
  if (!expr) return null
  const parts = expr.split(/([+\-×÷])/).filter((part) => part !== '')
  if (parts.length === 0 || parts.length % 2 === 0) return null
  const nums: number[] = []
  const ops: string[] = []
  for (let i = 0; i < parts.length; i += 1) {
    if (i % 2 === 0) {
      if (!/^\d+(\.\d*)?$/.test(parts[i])) return null
      const n = Number(parts[i])
      if (!Number.isFinite(n)) return null
      nums.push(n)
    } else if (!isOperator(parts[i])) {
      return null
    } else {
      ops.push(parts[i])
    }
  }
  const folded: number[] = [nums[0]]
  const addOps: string[] = []
  for (let i = 0; i < ops.length; i += 1) {
    const right = nums[i + 1]
    if (ops[i] === '×' || ops[i] === '÷') {
      const left = folded.pop()
      if (left == null) return null
      if (ops[i] === '÷' && right === 0) return null
      folded.push(ops[i] === '×' ? left * right : left / right)
    } else {
      folded.push(right)
      addOps.push(ops[i])
    }
  }
  let acc = folded[0]
  for (let i = 0; i < addOps.length; i += 1) {
    acc = addOps[i] === '+' ? acc + folded[i + 1] : acc - folded[i + 1]
  }
  if (!Number.isFinite(acc)) return null
  return Math.round(acc * 100) / 100
}

/** @description 算式收成金额；纯数字去掉末尾小数点。算不出来则原样返回。 */
export function finalizeAmountExpression(current: string): string {
  const value = String(current ?? '').replace(/,/g, '').trim()
  if (!value) return ''
  if (!/[+\-×÷]/.test(value)) {
    return value.endsWith('.') ? value.slice(0, -1) : value
  }
  const result = evaluateAmountExpression(value)
  if (result == null) return value
  const text = result.toFixed(2)
  return text.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
}

/**
 * @description 将一枚按键应用到当前金额字符串；非法输入原样返回
 */
export function applyAmountPadKey(current: string, key: AmountPadKey): string {
  const value = String(current ?? '').replace(/,/g, '').trim()

  if (key === 'backspace') return value.slice(0, -1)
  if (key === '=') return finalizeAmountExpression(value)
  if (isOperator(key)) return appendOperator(value, key)

  const { head, tail } = splitTail(value)
  return `${head}${applyOperandKey(tail, key)}`
}
