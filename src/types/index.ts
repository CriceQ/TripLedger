/**
 * @file types.ts — 账单领域类型
 * @description
 * 类别、支付方式、币种白名单，以及一条账单 Expense 的字段约定。
 * 白名单是 as const 元组，类型和运行时校验都从这里取，避免两处各写一份。
 */

/** 支出分类（旅行 / 日常支出）。顺序即界面展示顺序。 */
export const CATEGORIES = ["交通", "住宿", "餐饮", "门票", "购物", "其他"] as const

/** 收入分类（仅日常账本 · 收入态） */
export const INCOME_CATEGORIES = [
  '工资',
  '奖金',
  '红包',
  '理财',
  '退款',
  '其他',
] as const

export type ExpenseCategory = (typeof CATEGORIES)[number]
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number]
/** 账单分类：支出 ∪ 收入（「其他」两边共用） */
export type Category = ExpenseCategory | IncomeCategory

/** 校验分类是否在支出或收入白名单内 */
export function isKnownCategory(value: string): value is Category {
  return (
    (CATEGORIES as readonly string[]).includes(value) ||
    (INCOME_CATEGORIES as readonly string[]).includes(value)
  )
}

/** 支付方式白名单。 */
export const PAYMENT_METHODS = ["现金", "微信", "支付宝", "银行卡", "其他"] as const

/** 支持的币种代码。默认币种校验也用这份列表。 */
export const CURRENCIES = ["CNY", "USD", "HKD", "JPY", "EUR"] as const

/** 账本场景：旅行 / 日常（spaces.spaceType） */
export const SPACE_TYPES = ['travel', 'daily'] as const
export type SpaceType = (typeof SPACE_TYPES)[number]

/** 账单收支：支出 / 收入（expenses.transactionType） */
export const TRANSACTION_TYPES = ['expense', 'income'] as const
export type TransactionType = (typeof TRANSACTION_TYPES)[number]

/**
 * @description 早期收入误存 category=其他、item=工资 → 回读提升为收入分类。
 */
export function coerceIncomeCategory(
  category: string,
  item: string,
  transactionType: TransactionType,
): Category {
  const normalized: Category = isKnownCategory(category) ? category : '其他'
  if (transactionType !== 'income') return normalized
  if (normalized !== '其他') return normalized
  const title = item.trim()
  if (
    (INCOME_CATEGORIES as readonly string[]).includes(title) &&
    title !== '其他'
  ) {
    return title as Category
  }
  return normalized
}

/** 一条账单。本地缓存、云端记录和导入草稿都围绕这个形状。 */
export type Expense = {
  id: string
  date: string
  time: string
  location: string
  tripName: string
  category: Category
  item: string
  amount: number
  currency: string
  paymentMethod: string
  receipt: string
  note: string
  /** 支出 / 收入；旧数据缺省按支出 */
  transactionType: TransactionType
  /**
   * 分类专属扩展（交通：出发地/目的地/车次；住宿：酒店名；门票：景点/场馆）。
   * 无扩展时可为 undefined；值统一存字符串。
   */
  metadata?: Record<string, string>
  /** 记下这笔账的人在 PocketBase users 表中的 id。 */
  createdById: string
  /** 来自 expand.createdBy 的显示名。没有 expand 时可能是空串。 */
  createdByName: string
  /**
   * 来自 expand.createdBy.protectMyExpenses。
   * true 时，非创建者不可改删该账单；缺省/旧数据视为 false。
   */
  createdByProtectMyExpenses: boolean
  /** PocketBase 自动日期字段 `created`（ISO）。缺失时为空串。 */
  created: string
  /** PocketBase 自动日期字段 `updated`（ISO）。用于判断「已编辑」。 */
  updated: string
  /** 仅本地：离线或保存失败后，等待上传的标记。 */
  isPending?: boolean
}
