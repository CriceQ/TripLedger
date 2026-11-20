/**
 * @file 记账表单的草稿类型、字段样式与纯函数
 * @description
 * FormDraft 是「全局草稿池」：交通/住宿/门票专属字段与通用字段并列平铺，
 * 切换分类只改 category，绝不清空其它字段；提交时再裁成 metadata。
 */
import type { Category, Expense, TransactionType } from '@/types'
import { CATEGORIES } from '@/types'
import type { ExpenseMetadata } from '@/lib/expenseMetadata'
import { parseExpenseMetadata } from '@/lib/expenseMetadata'
import {
  formatAmountWithCurrency,
  type CurrencyDisplayMode,
} from '@/utils/currencyDisplay'

/** 提交给上层的草稿：去掉服务端/本地生成的 id、创建者、时间戳与 pending 标记。 */
export type ExpenseDraft = Omit<
  Expense,
  | 'id'
  | 'createdById'
  | 'createdByName'
  | 'createdByProtectMyExpenses'
  | 'created'
  | 'updated'
  | 'isPending'
>

/**
 * 表单全局草稿池。
 * 金额保持字符串，避免受控 input 在输入过程中被 Number 截断小数点。
 * 专属字段平铺（不用单一 metadata），分类切换时全部保留。
 */
export type FormDraft = {
  date: string
  time: string
  location: string
  tripName: string
  category: Category | ''
  item: string
  amount: string
  currency: string
  paymentMethod: string
  receipt: string
  note: string
  /** 支出 / 收入；旅行账本固定 expense */
  transactionType: TransactionType
  /** 交通：出发地 */
  origin: string
  /** 交通：目的地 */
  destination: string
  /** 交通：航班/车次（对外 metadata 仍用 transportNo） */
  transportNo: string
  /** 住宿：酒店/民宿名 */
  lodgingName: string
  /** 门票：景点/场馆 */
  spot: string
}

/** 挂载时的日期/时间基线：用于判断用户是否改过时间（仅改时间也要落盘） */
export type DraftTimeBaseline = {
  date: string
  time: string
}

/**
 * 统一下划线控件样式：并排字段（日期/时间、支付/备注）必须同高同内边距，
 * 否则视觉上会「一高一矮」。
 */
const underlineField =
  'box-border flex h-8 w-full min-w-0 items-center border-0 border-b border-[#e9e9e7]/70 bg-transparent px-0 py-0 text-sm font-light leading-none text-ink-body outline-none transition-colors duration-500 ease-in-out focus:border-b-[#d4d4cf] focus:outline-none'

/** scroll-mb-[120px]：键盘弹起时预留底部空间，避免金额/输入框被遮挡。 */
export const softField = `${underlineField} scroll-mb-[120px] placeholder:text-mute-warm-soft`

export const lineField = `${underlineField} scroll-mb-[120px] placeholder:text-mute-warm-soft`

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
 * @description 本地当前时间 HH:mm，与 TimePicker 格式一致。
 */
export function nowLocalTime(): string {
  const now = new Date()
  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

/**
 * @description
 * 为当前行程挑一个合理默认日期。
 * `dates` 来自该行程已有账单日，不是行程日历起止；
 * 今天晚于最晚账单日时仍用今天（尚未记今天时不能回落到昨天）。
 * - 无有效日期 → 今天
 * - 今天落在 [最早, 最晚] → 今天
 * - 今天晚于最晚 → 今天
 * - 今天早于最早 → 最早一天（贴近行程已有区间）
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
  if (today > latest) return today
  return earliest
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
 * @description 主币种合计文案，跟随「币种显示」偏好。
 */
export function formatPrimaryAmount(
  currency: string,
  amount: number,
  mode: CurrencyDisplayMode = 'code',
) {
  return formatAmountWithCurrency(amount, currency, mode)
}

/** 草稿池专属字段形状 */
export type DraftPoolFields = {
  origin: string
  destination: string
  transportNo: string
  lodgingName: string
  spot: string
}

/** 草稿池专属字段的空值 */
export const EMPTY_POOL_FIELDS: DraftPoolFields = {
  origin: '',
  destination: '',
  transportNo: '',
  lodgingName: '',
  spot: '',
}

/**
 * @description 把 PB/旧草稿里的 metadata 摊平进池字段。
 */
export function poolFieldsFromMetadata(raw: unknown): DraftPoolFields {
  const meta = parseExpenseMetadata(raw)
  return {
    origin: meta.origin ?? '',
    destination: meta.destination ?? '',
    transportNo: meta.transportNo ?? '',
    lodgingName: meta.lodgingName ?? '',
    spot: meta.spot ?? '',
  }
}

/**
 * @description 草稿池 → 供校验/拼标题/裁剪用的 metadata 视图（含空串，不裁剪）。
 */
export function draftPoolAsMetadata(draft: FormDraft): ExpenseMetadata {
  return {
    origin: draft.origin,
    destination: draft.destination,
    transportNo: draft.transportNo,
    lodgingName: draft.lodgingName,
    spot: draft.spot,
  }
}

/**
 * @description
 * 恢复时的智能分类：已有合法 category 则沿用；
 * 否则按池里已有专属数据推断（出发地→交通，酒店→住宿，景点→门票）。
 */
export function inferCategoryFromPool(draft: FormDraft): Category | '' {
  if ((CATEGORIES as readonly string[]).includes(draft.category)) {
    return draft.category
  }
  if (
    draft.origin.trim() !== '' ||
    draft.destination.trim() !== '' ||
    draft.transportNo.trim() !== ''
  ) {
    return '交通'
  }
  if (draft.lodgingName.trim() !== '') return '住宿'
  if (draft.spot.trim() !== '') return '门票'
  return ''
}
