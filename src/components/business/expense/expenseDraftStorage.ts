/**
 * @file 记账页静默草稿（localStorage）
 * @description
 * 仅新建模式使用。完整 FormDraft 草稿池落盘（含时间与全部分类专属字段）。
 * 切 Tab / 杀进程后可恢复；提交成功或手动清空时删除。
 * 与基线一起存储，保证「只改了时间」也能正确恢复。
 */
import {
  CATEGORIES,
  CURRENCIES,
  isKnownCategory,
  type Category,
} from '@/types'
import {
  poolFieldsFromMetadata,
  type DraftTimeBaseline,
  type FormDraft,
} from '@/components/business/expense/expenseFormHelpers'

/** 用户设备已写入的 key，勿改名。 */
export const EXPENSE_DRAFT_KEY = 'expense_draft'
/** 上次选中的记账分类（无草稿时作默认值）。 */
export const LAST_CATEGORY_KEY = 'last_category'

/**
 * @description 读取记忆分类；无效或缺失时回落「餐饮」。
 */
export function loadLastCategory(): Category {
  try {
    const raw = localStorage.getItem(LAST_CATEGORY_KEY)
    if (raw && (CATEGORIES as readonly string[]).includes(raw)) {
      return raw as Category
    }
  } catch {
    /* ignore */
  }
  return '餐饮'
}

/**
 * @description 记忆当前分类（切换分类或记账成功时调用）。
 */
export function saveLastCategory(category: Category): void {
  if (!(CATEGORIES as readonly string[]).includes(category)) return
  try {
    localStorage.setItem(LAST_CATEGORY_KEY, category)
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

/**
 * @description 从 localStorage 读草稿；损坏、空或无意义则清 key 并返回 null。
 * 兼容：旧版裸 FormDraft / `{ metadata }`；新版 `{ draft, baseline }`。
 */
export function loadExpenseDraft(): FormDraft | null {
  try {
    const raw = localStorage.getItem(EXPENSE_DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as
      | (Partial<FormDraft> & { metadata?: unknown })
      | StoredExpenseDraft

    if (typeof parsed !== 'object' || parsed === null) {
      clearExpenseDraft()
      return null
    }

    const wrapped = parsed as StoredExpenseDraft
    const isWrapped =
      wrapped.draft != null && typeof wrapped.draft === 'object' && !Array.isArray(wrapped.draft)

    const draft = normalizeDraft(
      isWrapped
        ? (wrapped.draft as Partial<FormDraft> & { metadata?: unknown })
        : (parsed as Partial<FormDraft> & { metadata?: unknown }),
    )
    const baseline = isWrapped ? wrapped.baseline : undefined

    if (!isExpenseDraftMeaningful(draft, baseline ?? null)) {
      clearExpenseDraft()
      return null
    }
    return draft
  } catch {
    clearExpenseDraft()
    return null
  }
}

/**
 * @description 写入完整草稿池 + 基线；无意义内容则删 key。
 */
export function saveExpenseDraft(
  draft: FormDraft,
  baseline?: DraftTimeBaseline | null,
): void {
  if (!isExpenseDraftMeaningful(draft, baseline)) {
    clearExpenseDraft()
    return
  }
  const payload: StoredExpenseDraft = {
    draft,
    ...(baseline ? { baseline } : {}),
  }
  localStorage.setItem(EXPENSE_DRAFT_KEY, JSON.stringify(payload))
}

/**
 * @description 删除本地草稿。
 */
export function clearExpenseDraft(): void {
  localStorage.removeItem(EXPENSE_DRAFT_KEY)
}
