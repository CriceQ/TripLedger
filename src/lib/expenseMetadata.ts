/**
 * @file 分类专属 metadata 约定
 * @description
 * 交通 / 住宿 / 门票的动态字段 key 与提交时的裁剪。其它分类不写 metadata（或存空对象）。
 */
import type { Category } from '@/types'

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
 * @description 交通 / 住宿 / 门票走专属字段，不再显示通用「项目/说明」大框。
 */
export function usesCategoryExtraFields(category: Category | ''): boolean {
  return category === '交通' || category === '住宿' || category === '门票'
}

/**
 * @description 通用说明框的 placeholder（仅非专属分类使用）。
 */
export function itemPlaceholderFor(_category: Category | ''): string {
  return '吃了什么、买了什么…'
}

/**
 * @description 由专属字段拼列表标题；拼不出时返回空串。
 */
export function composeItemFromMetadata(
  category: Category | '',
  metadata: ExpenseMetadata | undefined,
): string {
  const source = metadata ?? {}
  if (category === '交通') {
    const origin = String(source.origin ?? '').trim()
    const destination = String(source.destination ?? '').trim()
    if (origin && destination) return `${origin} - ${destination}`
    return origin || destination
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
 * 门票仍走专属「景点」字段（表单已隐藏通用说明框）；餐饮/购物/其他走说明框。
 */
export function validateCategoryTitle(
  category: Category | '',
  metadata: ExpenseMetadata | undefined,
  item: string,
): string | null {
  const source = metadata ?? {}
  if (category === '交通') {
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
  if (!item.trim()) return '请填写具体说明（如吃了什么、买了什么）'
  return null
}

/**
 * @description metadata 是否有任意非空值（草稿脏检测用）。
 */
export function hasMeaningfulMetadata(metadata: ExpenseMetadata | undefined): boolean {
  if (!metadata) return false
  return Object.values(metadata).some((value) => String(value ?? '').trim() !== '')
}
