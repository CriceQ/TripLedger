import type { Expense } from '@/types'

/**
 * @description
 * 解析创建者角标文案：无 id 视为旧数据不展示；
 * 与当前登录用户同 id 显示「我」，否则取姓名首字。
 * @param expense 账单
 * @param selfId 当前登录用户 id；空串表示 auth 未就绪
 * @returns 角标数据；没有创建者 id 时返回 null（不展示）
 */
export function creatorLabel(
  expense: Expense,
  selfId: string,
): { initial: string; name: string; isSelf: boolean } | null {
  const id = expense.createdById?.trim()
  if (!id) return null
  if (selfId && id === selfId) {
    return { initial: '我', name: '我', isSelf: true }
  }
  // 成员名缺失时用「成员」兜底，避免空白气泡；首字仍空时用「·」，防止圆点里空白。
  const name = expense.createdByName?.trim() || '成员'
  return { initial: name.charAt(0) || '·', name, isSelf: false }
}
