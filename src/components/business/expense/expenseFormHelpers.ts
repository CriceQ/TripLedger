/**
 * @file 记账表单的草稿类型、字段样式与纯函数
 */
import type { Expense } from '@/types'

/** 提交给上层的草稿：去掉服务端/本地生成的 id、创建者、时间戳与 pending 标记。 */
export type ExpenseDraft = Omit<
  Expense,
  'id' | 'createdById' | 'createdByName' | 'created' | 'updated' | 'isPending'
>
/**
 * 表单内部草稿：金额保持字符串，避免受控 input 在输入过程中被 Number 截断小数点。
 */
export type FormDraft = Omit<ExpenseDraft, 'amount'> & { amount: string }

/**
 * 统一下划线控件样式：并排字段（日期/时间、支付/备注）必须同高同内边距，
 * 否则视觉上会「一高一矮」。
 */
const underlineField =
  'box-border flex h-8 w-full min-w-0 items-center border-0 border-b border-[#e9e9e7]/70 bg-transparent px-0 py-0 text-sm font-light leading-none text-[#37352f] outline-none transition-colors duration-500 ease-in-out focus:border-b-[#d4d4cf] focus:outline-none'

/** scroll-mb-[120px]：键盘弹起时预留底部空间，避免金额/输入框被遮挡。 */
export const softField = `${underlineField} scroll-mb-[120px] placeholder:text-[#9b9a97]`

export const lineField = `${underlineField} scroll-mb-[120px] placeholder:text-[#9b9a97]`

/**
 * @description
 * 票据字段仍写入 payload，保证与旧数据/同步协议兼容；
 * UI 已移除收据上传，故新建时始终回落为空串。
 * @param initial 编辑中的原账单；新建时缺省
 * @returns 原票据字符串；没有则为空串
 */
export function preservedReceipt(initial?: Expense) {
  return initial?.receipt ?? ''
}

/**
 * @description 本地时区「今天」的 YYYY-MM-DD，避免 toISOString 的 UTC 日界线偏移。
 * @returns 本地日期字符串
 */
export function todayLocal(): string {
  const now = new Date()
  // getMonth 从 0 起算，+1 才是公历月；月日补成两位，字符串比较才和日期顺序一致
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/**
 * @description
 * 为当前行程挑一个合理默认日期：
 * - 行程无有效日期 → 今天
 * - 今天落在行程区间内 → 今天（记账最常见）
 * - 否则 → 行程最晚一天（已结束行程补记时更贴近）
 * @param dates 行程日期列表（可能含非法项）
 * @param today 本地今天，YYYY-MM-DD
 * @returns 表单初始日期
 */
export function defaultDateForTrip(dates: string[], today: string): string {
  const valid = dates.filter((date) => /^\d{4}-\d{2}-\d{2}/.test(date)).sort()
  if (valid.length === 0) return today
  const earliest = valid[0]
  const latest = valid[valid.length - 1]
  if (today >= earliest && today <= latest) return today
  return latest
}

/**
 * @description 按行程名取日期列表；找不到时返回空数组，避免调用方再做空值判断。
 * @param trips 行程名与日期
 * @param name 目标行程名
 * @returns 该行程的日期；无匹配则为 []
 */
export function datesFor(trips: { name: string; dates: string[] }[], name: string): string[] {
  return trips.find((trip) => trip.name === name)?.dates ?? []
}

/**
 * @description
 * 主币种展示：CNY/¥ 用人民币符号紧贴金额，其它币种用「代码 + 空格」，
 * 避免多币种混排时观感不一致。
 * @param currency 币种代码或符号
 * @param amount 该币种合计
 * @returns 主行金额文案
 */
export function formatPrimaryAmount(currency: string, amount: number) {
  // 固定两位小数，和次行 toFixed(2) 对齐，避免主次行位数不齐
  const value = amount.toFixed(2)
  return currency === 'CNY' || currency === '¥' ? `¥${value}` : `${currency} ${value}`
}
