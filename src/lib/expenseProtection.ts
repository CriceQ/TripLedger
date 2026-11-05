/**
 * @file 基于创建者意愿的账单保护
 * @description
 * 是否可改删取决于「创建者」的 protectMyExpenses，而不是查看者本地开关。
 * 自己的账单永远可改；创建者未开启保护时，他人也可改。
 * 列表里的 expand 可能过期，关键操作前应调用 resolveExpenseProtectedLive。
 */
import { fetchUserProtectMyExpenses } from '@/api/userPreferences'
import type { Expense } from '@/types'

const PROTECTED_TOAST = '对方开启了账单保护，你无法修改这笔账单。'
const VERIFY_FAIL_TOAST = '无法确认账单保护状态，请稍后重试'

/**
 * @description 仅用本地缓存字段判断（可能过期；适合锁标展示与乐观快路径）。
 */
export function isExpenseProtectedFromViewer(
  expense: Pick<Expense, 'createdById' | 'createdByProtectMyExpenses'>,
  selfId: string,
): boolean {
  const creatorId = expense.createdById?.trim() ?? ''
  const me = selfId.trim()
  if (!creatorId || !me) return false
  if (creatorId === me) return false
  return Boolean(expense.createdByProtectMyExpenses)
}

/** 列表拦截用 Toast 文案 */
export function expenseProtectedToast(): string {
  return PROTECTED_TOAST
}

export function expenseProtectVerifyFailToast(): string {
  return VERIFY_FAIL_TOAST
}

/**
 * @description 他人已开启保护时，卡片上显示极淡锁标。
 */
export function shouldShowExpenseProtectLock(
  expense: Pick<Expense, 'createdById' | 'createdByProtectMyExpenses'>,
  selfId: string,
): boolean {
  return isExpenseProtectedFromViewer(expense, selfId)
}

export type LiveProtectResult = {
  /** true = 应拦截改删 */
  blocked: boolean
  /** 创建者当前云端开关；自己的账单为 false */
  protectMyExpenses: boolean
  creatorId: string
}

/**
 * @description
 * 进编辑 / 删除 / 保存前实时核对创建者开关。
 * 自己的账单直接放行；无创建者 id 的旧数据放行。
 */
export async function resolveExpenseProtectedLive(
  expense: Pick<Expense, 'createdById' | 'createdByProtectMyExpenses'>,
  selfId: string,
): Promise<LiveProtectResult> {
  const creatorId = expense.createdById?.trim() ?? ''
  const me = selfId.trim()
  if (!creatorId || !me || creatorId === me) {
    return { blocked: false, protectMyExpenses: false, creatorId }
  }
  const protectMyExpenses = await fetchUserProtectMyExpenses(creatorId)
  return {
    blocked: protectMyExpenses,
    protectMyExpenses,
    creatorId,
  }
}
