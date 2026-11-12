/**
 * @file 账单列表单行适配
 * @description 把「带 id 的稳定列表回调」绑成 ExpenseCard 要的无参回调；从 ExpenseList 抽出以压体积。
 */
import { memo, useCallback } from 'react'
import type { Expense } from '@/types'
import ExpenseCard from '@/components/business/expense/ExpenseCard'

type ExpenseListItemProps = {
  expense: Expense
  open: boolean
  selectMode: boolean
  checked: boolean
  selfId: string
  showLock: boolean
  onOpenChange: (id: string, next: boolean) => void
  onEdit: (id: string) => void
  onRequestDelete: (id: string) => void
  onLongPress: (id: string) => void
  onToggleSelect: (id: string) => void
}

/** @description memo 行：避免 map 内联箭头导致卡片 memo 失效 */
const ExpenseListItem = memo(function ExpenseListItem({
  expense,
  open,
  selectMode,
  checked,
  selfId,
  showLock,
  onOpenChange,
  onEdit,
  onRequestDelete,
  onLongPress,
  onToggleSelect,
}: ExpenseListItemProps) {
  const id = expense.id
  const handleOpenChange = useCallback(
    (next: boolean) => onOpenChange(id, next),
    [id, onOpenChange],
  )
  const handleEdit = useCallback(() => onEdit(id), [id, onEdit])
  const handleRequestDelete = useCallback(
    () => onRequestDelete(id),
    [id, onRequestDelete],
  )
  const handleLongPress = useCallback(() => onLongPress(id), [id, onLongPress])
  const handleToggleSelect = useCallback(
    () => onToggleSelect(id),
    [id, onToggleSelect],
  )

  return (
    <ExpenseCard
      expense={expense}
      open={open}
      onOpenChange={handleOpenChange}
      onEdit={handleEdit}
      onRequestDelete={handleRequestDelete}
      onLongPress={handleLongPress}
      onToggleSelect={handleToggleSelect}
      selectMode={selectMode}
      checked={checked}
      selfId={selfId}
      showLock={showLock}
    />
  )
})

export default ExpenseListItem
