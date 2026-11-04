/**
 * @file 账单列表（左滑删除 / 短按编辑 / 长按菜单）
 * @description
 * 手势在卡片内完成：纵向交给页面滚动，横向只允许左滑露出删除。
 * 删除一律先确认。创建者角标只读本地 PocketBase authStore，不发请求，因此没有网络异常分支。
 * resetKey 变化时收起已滑开的卡片，避免切换筛选后残留删除条。
 */
import { useEffect, useState } from 'react'
import { pb } from '@/api/pocketbase'
import type { Expense } from '@/types'
import ActionSheet from '@/components/ui/ActionSheet'
import CenterModal from '@/components/ui/CenterModal'
import ExpenseCard from '@/components/business/expense/ExpenseCard'

type ExpenseListProps = {
  expenses: Expense[]
  /** 外部切换行程/筛选时递增，用于强制收起已滑开的卡片。 */
  resetKey?: number
  onEdit: (id: string) => void
  onDelete: (id: string) => void
}

/**
 * @description 账单列表：左滑删除、短按编辑、长按 ActionSheet，删除前二次确认。
 * @param props.expenses 当前筛选后的账单
 * @param props.resetKey 切换上下文时收起滑开项
 * @param props.onEdit 进入编辑
 * @param props.onDelete 确认删除后回调
 * @returns 卡片列表，以及操作菜单和删除确认弹窗
 */
export default function ExpenseList({
  expenses,
  resetKey = 0,
  onEdit,
  onDelete,
}: ExpenseListProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [sheetId, setSheetId] = useState<string | null>(null)
  // 只同步读 PocketBase authStore（本地缓存，不发请求，无网络异常分支）；auth 未就绪时 id 为空串，creatorLabel 会按「非自己」处理。
  const selfId = String(pb.authStore.record?.id ?? '')
  const sheetExpense = sheetId
    ? expenses.find((item) => item.id === sheetId)
    : undefined

  // 行程或筛选切换时 resetKey 递增，强制收起已滑开的删除条，避免新列表仍露删除按钮
  useEffect(() => {
    setOpenId(null)
  }, [resetKey])

  if (expenses.length === 0) {
    return <p className="text-sm font-light text-[#9ca3af]">还没有记录</p>
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        {expenses.map((expense) => (
          <ExpenseCard
            key={expense.id}
            expense={expense}
            open={openId === expense.id}
            onOpenChange={(next) => setOpenId(next ? expense.id : null)}
            onEdit={() => {
              setOpenId(null)
              onEdit(expense.id)
            }}
            onRequestDelete={() => setConfirmId(expense.id)}
            onLongPressMenu={() => {
              setOpenId(null)
              setSheetId(expense.id)
            }}
            selfId={selfId}
          />
        ))}
      </div>

      {/* 项目名缺失或账单已不在列表时，标题回落「账单操作」，避免顶栏空白 */}
      <ActionSheet
        open={Boolean(sheetId)}
        title={sheetExpense?.item?.trim() || '账单操作'}
        onClose={() => setSheetId(null)}
        actions={[
          {
            label: '编辑',
            onClick: () => {
              const id = sheetId
              setSheetId(null)
              if (id) onEdit(id)
            },
          },
          {
            label: '删除',
            danger: true,
            onClick: () => {
              const id = sheetId
              setSheetId(null)
              // 走同一套确认弹窗，避免 ActionSheet 直接硬删。
              if (id) setConfirmId(id)
            },
          },
        ]}
      />

      <CenterModal
        open={Boolean(confirmId)}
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
