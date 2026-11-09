/**
 * @file 从已有账单生成「复制为新账单」的表单种子
 * @description
 * 只携带分类 / 说明 / 金额 / 支付 / 币种；日期时间由调用方写入「此刻」。
 */
import type { Category, Expense } from '@/types'
import { CATEGORIES } from '@/types'
import type { FormDraft } from '@/components/business/expense/expenseFormHelpers'

/** 记账页回填用的复制种子（不含时间） */
export type ExpenseCopySeed = {
  category: Category
  item: string
  amount: string
  paymentMethod: string
  currency: string
}

/** @description 从账单抽出可回填字段 */
export function seedFromExpense(expense: Expense): ExpenseCopySeed {
  const category = (CATEGORIES as readonly string[]).includes(expense.category)
    ? expense.category
    : '餐饮'
  return {
    category,
    item: String(expense.item ?? '').trim(),
    amount: String(expense.amount ?? ''),
    paymentMethod: String(expense.paymentMethod ?? '').trim(),
    currency: String(expense.currency ?? '').trim(),
  }
}

type CopyClock = {
  date: string
  time: string
}

/**
 * @description 把复制种子写进草稿；日期时间用 clock，不复刻原账单时间。
 */
export function applyCopySeedToDraft(
  current: FormDraft,
  seed: ExpenseCopySeed,
  clock: CopyClock,
  clampCategory: (category: string, tripName: string) => Category,
): FormDraft {
  const category = clampCategory(seed.category, current.tripName)
  const safeCategory = (CATEGORIES as readonly string[]).includes(category)
    ? category
    : current.category
  return {
    ...current,
    date: clock.date,
    time: clock.time,
    category: safeCategory,
    item: seed.item,
    amount: seed.amount,
    currency: seed.currency || current.currency,
    paymentMethod: seed.paymentMethod,
  }
}
