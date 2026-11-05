/**
 * @file 记账页静默草稿（localStorage）
 * @description
 * 仅新建模式使用。切 Tab / 杀进程后可恢复；提交成功或手动清空时删除。
 */
import { CATEGORIES, CURRENCIES, type Category } from '@/types'
import { type FormDraft } from '@/components/business/expense/expenseFormHelpers'
import {
  hasMeaningfulMetadata,
  parseExpenseMetadata,
} from '@/lib/expenseMetadata'

/** 用户设备已写入的 key，勿改名。 */
export const EXPENSE_DRAFT_KEY = 'expense_draft'

/**
 * @description 是否算「用户动过笔」：仅默认日期/币种/行程不算脏。
 */
export function isExpenseDraftMeaningful(draft: FormDraft): boolean {
  return (
    draft.amount.trim() !== '' ||
    draft.item.trim() !== '' ||
    draft.note.trim() !== '' ||
    draft.time.trim() !== '' ||
    draft.paymentMethod.trim() !== '' ||
    draft.location.trim() !== '' ||
    hasMeaningfulMetadata(draft.metadata) ||
    (CATEGORIES as readonly string[]).includes(draft.category)
  )
}

/**
 * @description 从 localStorage 读草稿；损坏或空则返回 null。
 */
export function loadExpenseDraft(): FormDraft | null {
  try {
    const raw = localStorage.getItem(EXPENSE_DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<FormDraft>
    if (typeof parsed !== 'object' || parsed === null) return null

    const categoryRaw = typeof parsed.category === 'string' ? parsed.category : ''
    const category = (CATEGORIES as readonly string[]).includes(categoryRaw)
      ? (categoryRaw as Category)
      : ('' as Category)
    const currencyRaw = typeof parsed.currency === 'string' ? parsed.currency.trim() : ''
    const currency = (CURRENCIES as readonly string[]).includes(currencyRaw)
      ? currencyRaw
      : 'CNY'

    const draft: FormDraft = {
      date: typeof parsed.date === 'string' ? parsed.date : '',
      time: typeof parsed.time === 'string' ? parsed.time : '',
      location: typeof parsed.location === 'string' ? parsed.location : '',
      tripName: typeof parsed.tripName === 'string' ? parsed.tripName : '',
      category,
      item: typeof parsed.item === 'string' ? parsed.item : '',
      amount: typeof parsed.amount === 'string' ? parsed.amount : '',
      currency,
      paymentMethod:
        typeof parsed.paymentMethod === 'string' ? parsed.paymentMethod : '',
      receipt: typeof parsed.receipt === 'string' ? parsed.receipt : '',
      note: typeof parsed.note === 'string' ? parsed.note : '',
      metadata: parseExpenseMetadata(parsed.metadata),
    }

    return isExpenseDraftMeaningful(draft) ? draft : null
  } catch {
    return null
  }
}

/**
 * @description 写入草稿；无意义内容则删 key。
 */
export function saveExpenseDraft(draft: FormDraft): void {
  if (!isExpenseDraftMeaningful(draft)) {
    clearExpenseDraft()
    return
  }
  localStorage.setItem(EXPENSE_DRAFT_KEY, JSON.stringify(draft))
}

/**
 * @description 删除本地草稿。
 */
export function clearExpenseDraft(): void {
  localStorage.removeItem(EXPENSE_DRAFT_KEY)
}
