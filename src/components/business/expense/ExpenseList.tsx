/**
 * @file 账单列表（左滑删除 / 短按编辑 / 长按多选）
 * @description
 * 手势在卡片内完成：纵向交给页面滚动，横向只允许左滑露出删除。
 * 单条删除一律先确认。改删拦截由上层 handleEdit / delete 实时核对创建者保护开关。
 */
import { useEffect, useState } from 'react'
import { pb } from '@/api/pocketbase'
import type { Expense } from '@/types'
import CenterModal from '@/components/ui/CenterModal'
import ExpenseCard from '@/components/business/expense/ExpenseCard'
import { shouldShowExpenseProtectLock } from '@/lib/expenseProtection'

type ExpenseListProps = {
  expenses: Expense[]
  /** 外部切换行程/筛选时递增，用于强制收起已滑开的卡片。 */
  resetKey?: number
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  selectMode?: boolean
  selectedIds?: Set<string>
  onEnterSelect?: (id: string) => void
  onToggleSelect?: (id: string) => void
}

/**
 * @description 账单列表：左滑删除、短按编辑、长按进多选；删除前二次确认。
 */
export default function ExpenseList({
  expenses,
  resetKey = 0,
  onEdit,
  onDelete,
  selectMode = false,
  selectedIds,
  onEnterSelect,
  onToggleSelect,
}: ExpenseListProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const selfId = String(pb.authStore.record?.id ?? '')

  useEffect(() => {
    setOpenId(null)
  }, [resetKey, selectMode])

  if (expenses.length === 0) {
    return <p className="text-sm font-light text-[#9ca3af]">还没有记录</p>
  }

  return (
    <>
      <div className={`flex flex-col gap-3 ${selectMode ? 'pb-40' : ''}`}>
        {expenses.map((expense) => (
          <ExpenseCard
            key={expense.id}
            expense={expense}
            open={!selectMode && openId === expense.id}
            onOpenChange={(next) => setOpenId(next ? expense.id : null)}
            onEdit={() => {
              setOpenId(null)
              onEdit(expense.id)
            }}
            onRequestDelete={() => setConfirmId(expense.id)}
            onEnterSelect={() => onEnterSelect?.(expense.id)}
            onToggleSelect={() => onToggleSelect?.(expense.id)}
            selectMode={selectMode}
            checked={Boolean(selectedIds?.has(expense.id))}
            selfId={selfId}
            showLock={shouldShowExpenseProtectLock(expense, selfId)}
          />
        ))}
      </div>

      <CenterModal
        open={Boolean(confirmId) && !selectMode}
        title="删除这笔账单？"
        onClose={() => setConfirmId(null)}
        onConfirm={() => {
          if (!confirmId) return
          onDelete(confirmId)
          setConfirmId(null)
          setOpenId(null)
        }}
        confirmLabel="确认删除"
        cancelLabel="取消"
      >
        <p className="px-5 py-3 text-center text-xs font-light text-[#9ca3af]">
          删除后无法恢复
        </p>
      </CenterModal>
    </>
  )
}
