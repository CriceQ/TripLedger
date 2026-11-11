/**
 * @file 分类专属 metadata 约定
 * @description
 * 交通 / 住宿 / 门票的动态字段 key 与提交时的裁剪。其它分类不写 metadata（或存空对象）。
 */
import {
  CATEGORIES,
  INCOME_CATEGORIES,
  type Category,
  type SpaceType,
  type TransactionType,
} from '@/types'

/** 日常行程可见分类（隐藏门票；保留住宿，走通用说明框） */
export const DAILY_CATEGORIES: readonly Category[] = [
  '餐饮',
  '交通',
  '住宿',
  '购物',
  '其他',
]

/**
 * 全局快捷标签默认兜底（旅行 / 日常共用）。
 * 用户自定义写入 localStorage 后，按分类覆盖对应项。
 */
export const DEFAULT_CATEGORY_QUICK_TAGS: Partial<
  Record<Category, readonly string[]>
> = {
  餐饮: ['早餐', '午餐', '晚餐', '夜宵', '小吃', '特产'],
  交通: ['公交', '打车', '高铁', '机票'],
  购物: ['超市', '网购'],
}

/** @deprecated 请用 DEFAULT_CATEGORY_QUICK_TAGS */
export const CATEGORY_QUICK_TAGS = DEFAULT_CATEGORY_QUICK_TAGS

/** 交通专属字段 */
export const TRANSPORT_META_KEYS = ['origin', 'destination', 'transportNo'] as const
/** 住宿专属字段（入住/退房改写备注；付钱日期用下方日期选择器） */
export const LODGING_META_KEYS = ['lodgingName'] as const
/** 门票专属字段 */
export const TICKET_META_KEYS = ['spot'] as const

export type TransportMetaKey = (typeof TRANSPORT_META_KEYS)[number]
export type LodgingMetaKey = (typeof LODGING_META_KEYS)[number]
export type TicketMetaKey = (typeof TICKET_META_KEYS)[number]
export type ExpenseMetaKey = TransportMetaKey | LodgingMetaKey | TicketMetaKey

/** 表单里 metadata 一律当字符串字典用 */
export type ExpenseMetadata = Record<string, string>

/**
 * @description 把未知值收成 string 字典；非对象或空则返回 {}。
 */
export function parseExpenseMetadata(raw: unknown): ExpenseMetadata {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const out: ExpenseMetadata = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string') {
      const trimmed = value.trim()
      if (trimmed) out[key] = trimmed
    } else if (value != null && value !== '') {
      out[key] = String(value).trim()
    }
  }
  return out
}

/**
 * @description 按当前分类只保留对应 key，去掉空串；无有效内容时返回 undefined（写入 PB 用 null/省略）。
 */
export function metadataForCategory(
  category: Category | '',
  metadata: ExpenseMetadata | undefined,
): ExpenseMetadata | undefined {
  const source = metadata ?? {}
  const keys =
    category === '交通'
      ? TRANSPORT_META_KEYS
      : category === '住宿'
        ? LODGING_META_KEYS
        : category === '门票'
          ? TICKET_META_KEYS
          : null
  if (!keys) return undefined
  const out: ExpenseMetadata = {}
  for (const key of keys) {
    const value = String(source[key] ?? '').trim()
    if (value) out[key] = value
  }
  return Object.keys(out).length > 0 ? out : undefined
}

/**
 * @description 行程名含「日常 / 开销」时视为日常记账场景（非旅行）。
 */
export function isDailyLedgerTrip(tripName: string): boolean {
  const name = tripName.trim()
  return name.includes('日常') || name.includes('开销')
}

/**
 * @description 是否按「日常账本」场景渲染分类/字段；优先 spaceType，其次行程名启发式。
 */
export function isDailyExpenseScene(
  spaceType?: SpaceType | null,
  tripName = '',
): boolean {
  if (spaceType === 'daily') return true
  if (spaceType === 'travel') return false
  return isDailyLedgerTrip(tripName)
}

/**
 * @description 按账本类型返回支出分类；日常隐藏门票，旅行为 6 项原序。
 */
export function categoriesForSpace(spaceType: SpaceType): readonly Category[] {
  return spaceType === 'daily' ? DAILY_CATEGORIES : CATEGORIES
}

/**
 * @description 按行程场景返回可用分类；日常隐藏门票，旅行为全量。
 * @deprecated 优先用 categoriesForSpace(spaceType)
 */
export function categoriesForTrip(tripName: string): readonly Category[] {
  return isDailyLedgerTrip(tripName) ? DAILY_CATEGORIES : CATEGORIES
}

/**
 * @description 按收支类型选分类栏；收入固定收入分类，支出优先按 spaceType。
 */
export function categoriesForTransaction(
  tripName: string,
  transactionType: TransactionType | '' = 'expense',
  spaceType?: SpaceType | null,
): readonly Category[] {
  if (transactionType === 'income') return INCOME_CATEGORIES
  if (spaceType === 'daily' || spaceType === 'travel') {
    return categoriesForSpace(spaceType)
  }
  return categoriesForTrip(tripName)
}

/**
 * @description 解析某分类的快捷标签：用户自定义优先，否则默认兜底。
 * 旅行 / 日常共用；无标签时返回空数组（表单不渲染）。
 * @param customMap 可选，传入已加载的自定义表，避免重复读 storage
 */
export function resolveCategoryQuickTags(
  category: Category | '',
  customMap?: Partial<Record<Category, string[]>> | null,
): readonly string[] {
  if (!category) return []
  if (customMap && Object.prototype.hasOwnProperty.call(customMap, category)) {
    const custom = customMap[category]
    return Array.isArray(custom) ? custom : []
  }
  return DEFAULT_CATEGORY_QUICK_TAGS[category] ?? []
}

/**
 * @description 快捷标签（全局）；spaceType 保留兼容，不再做日常限制。
 */
export function categoryQuickTagsFor(
  category: Category | '',
  _spaceType?: SpaceType | null,
  customMap?: Partial<Record<Category, string[]>> | null,
): readonly string[] {
  return resolveCategoryQuickTags(category, customMap)
}

/** @deprecated 请用 categoryQuickTagsFor */
export function dailyQuickTagsFor(
  category: Category | '',
  _tripName = '',
): readonly string[] {
  return categoryQuickTagsFor(category)
}

/**
 * @description 交通 / 住宿 / 门票走专属字段；日常账本下交通与住宿改回通用说明框。
 */
export function usesCategoryExtraFields(
  category: Category | '',
  tripName = '',
  spaceType?: SpaceType | null,
): boolean {
  if (
    isDailyExpenseScene(spaceType, tripName) &&
    (category === '交通' || category === '住宿')
  ) {
    return false
  }
  return category === '交通' || category === '住宿' || category === '门票'
}

/**
 * @description 通用说明框的 placeholder；按收支 / 账本场景切换文案。
 */
export function itemPlaceholderFor(
  _category: Category | '',
  tripName = '',
  transactionType: TransactionType | '' = 'expense',
  spaceType?: SpaceType | null,
): string {
  if (transactionType === 'income') {
    return '收入来源（如：10月工资、过节红包）'
  }
  if (isDailyExpenseScene(spaceType, tripName)) {
    return '例如：早饭、打车、超市…'
  }
  return '吃了什么、买了什么…'
}

/**
 * @description 由专属字段（及可选快捷标签）拼列表标题；拼不出时返回空串。
 * 旅行交通：有标签+起终点 →「机票（北京 - 上海）」；仅标签或仅路线则单独展示。
 */
export function composeItemFromMetadata(
  category: Category | '',
  metadata: ExpenseMetadata | undefined,
  tag = '',
): string {
  const source = metadata ?? {}
  if (category === '交通') {
    const origin = String(source.origin ?? '').trim()
    const destination = String(source.destination ?? '').trim()
    const route =
      origin && destination
        ? `${origin} - ${destination}`
        : origin || destination
    const label = tag.trim()
    if (label && route) return `${label}（${route}）`
    if (label) return label
    return route
  }
  if (category === '住宿') {
    return String(source.lodgingName ?? '').trim()
  }
  if (category === '门票') {
    return String(source.spot ?? '').trim()
  }
  return ''
}

/**
 * @description 按分类校验标题/专属字段；通过返回 null，否则返回 Toast 文案。
 * 日常行程的交通不要求起止点，走通用说明框；收入场景禁用支出口吻文案。
 */
export function validateCategoryTitle(
  category: Category | '',
  metadata: ExpenseMetadata | undefined,
  item: string,
  tripName = '',
  transactionType: TransactionType | '' = 'expense',
  spaceType?: SpaceType | null,
): string | null {
  if (transactionType === 'income') {
    if (!item.trim()) return '请填写收入说明'
    return null
  }
  const dailyScene = isDailyExpenseScene(spaceType, tripName)
  const source = metadata ?? {}
  if (category === '交通' && !dailyScene) {
    // 旅行交通：有说明可过；否则仍要求起终点
    if (item.trim()) return null
    const origin = String(source.origin ?? '').trim()
    const destination = String(source.destination ?? '').trim()
    if (!origin || !destination) return '请填写出发地和目的地'
    return null
  }
  if (category === '住宿') {
    if (!String(source.lodgingName ?? '').trim()) return '请填写酒店或民宿名称'
    return null
  }
  if (category === '门票') {
    if (!String(source.spot ?? '').trim()) {
      return '请填写具体说明（如吃了什么、买了什么）'
    }
    return null
  }
  if (!item.trim()) {
    return dailyScene
      ? '请填写具体说明（如早饭、打车、超市）'
      : '请填写具体说明（如吃了什么、买了什么）'
  }
  return null
}

/**
 * @description metadata 是否有任意非空值（草稿脏检测用）。
 */
export function hasMeaningfulMetadata(metadata: ExpenseMetadata | undefined): boolean {
  if (!metadata) return false
  return Object.values(metadata).some((value) => String(value ?? '').trim() !== '')
}
