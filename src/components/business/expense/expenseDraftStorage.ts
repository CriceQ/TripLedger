// size-exempt: 记账草稿读写与生命周期辅助同文件，逻辑内聚不宜碎片化
/**
 * @file 记账页静默草稿（localStorage）
 * @description
 * 仅新建模式使用。完整 FormDraft 草稿池落盘（含时间与全部分类专属字段）。
 * 按 spaceId 隔离，避免日常「工资」草稿污染旅行账本。
 * 切 Tab / 杀进程后可恢复；提交成功或手动清空时删除。
 */
import {
  CATEGORIES,
  CURRENCIES,
  isKnownCategory,
  type Category,
  type SpaceType,
} from '@/types'
import {
  poolFieldsFromMetadata,
  type DraftTimeBaseline,
  type FormDraft,
} from '@/components/business/expense/expenseFormHelpers'

/** 旧版全局 key（已废弃，读取后迁移/清除） */
export const EXPENSE_DRAFT_KEY = 'expense_draft'
/** 旧版记忆分类 key */
export const LAST_CATEGORY_KEY = 'last_category'

/**
 * @description 当前账本专属草稿 key；无 spaceId 时按场景兜底，绝不共用。
 */
export function expenseDraftStorageKey(
  spaceId: string | null | undefined,
  spaceType: SpaceType = 'travel',
): string {
  const id = String(spaceId ?? '').trim()
  if (id) return `expense_draft:${id}`
  return spaceType === 'daily' ? 'expense_draft_daily' : 'expense_draft_travel'
}

/**
 * @description 按账本场景记忆上次分类，日常/旅行互不覆盖。
 */
export function lastCategoryStorageKey(spaceType: SpaceType): string {
  return `last_category:${spaceType}`
}

/**
 * @description 读取记忆分类；无效或缺失时日常回落「餐饮」、旅行回落「交通」。
 */
export function loadLastCategory(spaceType: SpaceType = 'travel'): Category {
  const fallback: Category = spaceType === 'daily' ? '餐饮' : '交通'
  try {
    const raw = localStorage.getItem(lastCategoryStorageKey(spaceType))
    if (raw && (CATEGORIES as readonly string[]).includes(raw)) {
      return raw as Category
    }
    // 兼容旧全局 key：仅日常可继承，旅行不接日常记忆
    if (spaceType === 'daily') {
      const legacy = localStorage.getItem(LAST_CATEGORY_KEY)
      if (legacy && (CATEGORIES as readonly string[]).includes(legacy)) {
        return legacy as Category
      }
    }
  } catch {
    /* ignore */
  }
  return fallback
}

/**
 * @description 记忆当前分类（切换分类或记账成功时调用）。
 */
export function saveLastCategory(
  category: Category,
  spaceType: SpaceType = 'travel',
): void {
  if (!(CATEGORIES as readonly string[]).includes(category)) return
  try {
    localStorage.setItem(lastCategoryStorageKey(spaceType), category)
  } catch {
    /* ignore */
  }
}

type StoredExpenseDraft = {
  draft: FormDraft
  baseline?: DraftTimeBaseline
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function normalizeDraft(parsed: Partial<FormDraft> & { metadata?: unknown }): FormDraft {
  const categoryRaw = asString(parsed.category)
  const category = isKnownCategory(categoryRaw)
    ? categoryRaw
    : ('' as Category)
  const currencyRaw = asString(parsed.currency).trim()
  const currency = (CURRENCIES as readonly string[]).includes(currencyRaw)
    ? currencyRaw
    : 'CNY'

  const fromMeta = poolFieldsFromMetadata(parsed.metadata)
  return {
    date: asString(parsed.date),
    time: asString(parsed.time),
    location: asString(parsed.location),
    tripName: asString(parsed.tripName),
    category,
    item: asString(parsed.item),
    amount: asString(parsed.amount),
    currency,
    paymentMethod: asString(parsed.paymentMethod),
    receipt: asString(parsed.receipt),
    note: asString(parsed.note),
    transactionType:
      asString(parsed.transactionType).trim() === 'income' ? 'income' : 'expense',
    origin: asString(parsed.origin) || fromMeta.origin,
    destination: asString(parsed.destination) || fromMeta.destination,
    transportNo: asString(parsed.transportNo) || fromMeta.transportNo,
    lodgingName: asString(parsed.lodgingName) || fromMeta.lodgingName,
    spot: asString(parsed.spot) || fromMeta.spot,
  }
}

/**
 * @description
 * 是否算「用户写过内容」：核心字段、专属池，或相对基线改过日期/时间。
 * 仅切分类 / 未改时间的默认日期时间，不算脏。
 */
export function isExpenseDraftMeaningful(
  draft: FormDraft,
  baseline?: DraftTimeBaseline | null,
): boolean {
  if (
    draft.amount.trim() !== '' ||
    draft.item.trim() !== '' ||
    draft.note.trim() !== '' ||
    draft.paymentMethod.trim() !== '' ||
    draft.origin.trim() !== '' ||
    draft.destination.trim() !== '' ||
    draft.transportNo.trim() !== '' ||
    draft.lodgingName.trim() !== '' ||
    draft.spot.trim() !== ''
  ) {
    return true
  }
  if (baseline) {
    if (draft.time !== baseline.time || draft.date !== baseline.date) return true
  }
  return false
}

function readDraftFromKey(key: string): FormDraft | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as
      | (Partial<FormDraft> & { metadata?: unknown })
      | StoredExpenseDraft

    if (typeof parsed !== 'object' || parsed === null) {
      localStorage.removeItem(key)
      return null
    }

    const wrapped = parsed as StoredExpenseDraft
    const isWrapped =
      wrapped.draft != null &&
      typeof wrapped.draft === 'object' &&
      !Array.isArray(wrapped.draft)

    const draft = normalizeDraft(
      isWrapped
        ? (wrapped.draft as Partial<FormDraft> & { metadata?: unknown })
        : (parsed as Partial<FormDraft> & { metadata?: unknown }),
    )
    const baseline = isWrapped ? wrapped.baseline : undefined

    if (!isExpenseDraftMeaningful(draft, baseline ?? null)) {
      localStorage.removeItem(key)
      return null
    }
    return draft
  } catch {
    try {
      localStorage.removeItem(key)
    } catch {
      /* ignore */
    }
    return null
  }
}

/**
 * @description 从当前账本专属 key 读草稿；绝不回落到其它账本。
 * 旧版全局 key 直接清除，防止日常草稿串进旅行。
 */
export function loadExpenseDraft(
  spaceId?: string | null,
  spaceType: SpaceType = 'travel',
): FormDraft | null {
  try {
    // 废弃全局草稿：宁可丢一次，也不允许跨场景污染
    if (localStorage.getItem(EXPENSE_DRAFT_KEY)) {
      localStorage.removeItem(EXPENSE_DRAFT_KEY)
    }
  } catch {
    /* ignore */
  }
  return readDraftFromKey(expenseDraftStorageKey(spaceId, spaceType))
}

/**
 * @description 写入当前账本草稿池 + 基线；无意义内容则删 key。
 */
export function saveExpenseDraft(
  draft: FormDraft,
  baseline?: DraftTimeBaseline | null,
  spaceId?: string | null,
  spaceType: SpaceType = 'travel',
): void {
  const key = expenseDraftStorageKey(spaceId, spaceType)
  if (!isExpenseDraftMeaningful(draft, baseline)) {
    try {
      localStorage.removeItem(key)
    } catch {
      /* ignore */
    }
    return
  }
  const payload: StoredExpenseDraft = {
    draft,
    ...(baseline ? { baseline } : {}),
  }
  localStorage.setItem(key, JSON.stringify(payload))
}

/**
 * @description 删除当前账本本地草稿（并顺带清掉旧全局 key）。
 */
export function clearExpenseDraft(
  spaceId?: string | null,
  spaceType: SpaceType = 'travel',
): void {
  try {
    localStorage.removeItem(expenseDraftStorageKey(spaceId, spaceType))
    localStorage.removeItem(EXPENSE_DRAFT_KEY)
  } catch {
    /* ignore */
  }
}

/**
 * @description 登出时清掉全部记账草稿（含按账本拆分的 key 与旧全局 key）。
 */
export function clearAllExpenseDrafts(): void {
  try {
    localStorage.removeItem(EXPENSE_DRAFT_KEY)
    localStorage.removeItem('expense_draft_daily')
    localStorage.removeItem('expense_draft_travel')
    const doomed: string[] = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && key.startsWith('expense_draft:')) doomed.push(key)
    }
    for (const key of doomed) localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}
