/**
 * @file 账单列表（左滑删除 / 短按编辑 / 长按菜单）
 * @description
 * 手势在卡片内完成：纵向交给页面滚动，横向只允许左滑露出删除。
 * 长按弹出操作菜单（编辑 / 复制 / 多选 / 删除）；单条删除一律先确认。
 *
 * 性能：列表级回调用 useCallback 稳住引用；每行再经 memo 行组件绑定 id，
 * 避免 map 内联箭头导致 ExpenseCard 的 memo 失效。
 */
import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { pb } from '@/api/pocketbase'
import type { Expense } from '@/types'
import CenterModal from '@/components/ui/CenterModal'
import EmptyState from '@/components/ui/EmptyState'
import ExpenseCard from '@/components/business/expense/ExpenseCard'
import ExpenseCardMenuSheet from '@/components/business/expense/ExpenseCardMenuSheet'
import { shouldShowExpenseProtectLock } from '@/lib/expenseProtection'

type ExpenseListProps = {
  expenses: Expense[]
  /** 外部切换行程/筛选时递增，用于强制收起已滑开的卡片。 */
  resetKey?: number
  onEdit: (id: string) => void
  /** 可为 Promise；确认删除期间按钮会显示「删除中…」并锁死 */
  onDelete: (id: string) => void | Promise<void>
  /** 复制为新账单 → 跳转记账页并回填 */
  onCopy?: (id: string) => void
  selectMode?: boolean
  selectedIds?: Set<string>
  onToggleSelect?: (id: string) => void
  /** 菜单「多选」：进入多选并预勾该账单 */
  onEnterSelect?: (id: string) => void
}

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

/**
 * @description 单行适配层：把「带 id 的稳定列表回调」绑成 ExpenseCard 要的无参回调。
 */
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

/**
 * @description 账单列表：左滑删除、短按编辑、长按菜单。
 */
export default function ExpenseList({
  expenses,
  resetKey = 0,
  onEdit,
  onDelete,
  onCopy,
  selectMode = false,
  selectedIds,
  onToggleSelect,
  onEnterSelect,
}: ExpenseListProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const selfId = String(pb.authStore.record?.id ?? '')

  const menuExpense = useMemo(
    () => (menuId ? expenses.find((row) => row.id === menuId) : undefined),
    [expenses, menuId],
  )

  useEffect(() => {
    setOpenId(null)
    setMenuId(null)
  }, [resetKey, selectMode])

  const handleOpenChange = useCallback((id: string, next: boolean) => {
    setOpenId(next ? id : null)
  }, [])

  const handleEdit = useCallback(
    (id: string) => {
      setOpenId(null)
      onEdit(id)
    },
    [onEdit],
  )

  const handleRequestDelete = useCallback((id: string) => {
    setConfirmId(id)
  }, [])

  const handleLongPress = useCallback((id: string) => {
    setOpenId(null)
    setMenuId(id)
  }, [])

  const handleToggleSelect = useCallback(
    (id: string) => {
      onToggleSelect?.(id)
    },
    [onToggleSelect],
  )

  const handleCloseConfirm = useCallback(() => {
    if (deleting) return
    setConfirmId(null)
  }, [deleting])

  const handleConfirmDelete = useCallback(() => {
    if (!confirmId || deleting) return
    const id = confirmId
    setDeleting(true)
    void (async () => {
      try {
        await onDelete(id)
        setConfirmId(null)
        setOpenId(null)
        setMenuId(null)
      } finally {
        setDeleting(false)
      }
    })()
  }, [confirmId, deleting, onDelete])

  const handleCloseMenu = useCallback(() => {
    setMenuId(null)
  }, [])

  if (expenses.length === 0) {
    return (
      <EmptyState
        illustration="leaf"
        title="这里空空如也"
        hint="去记一笔吧"
      />
    )
  }

  return (
    <>
      <div className={`flex flex-col gap-3 ${selectMode ? 'pb-40' : ''}`}>
        {expenses.map((expense) => (
          <ExpenseListItem
            key={expense.id}
            expense={expense}
            open={!selectMode && openId === expense.id}
            selectMode={selectMode}
            checked={Boolean(selectedIds?.has(expense.id))}
            selfId={selfId}
            showLock={shouldShowExpenseProtectLock(expense, selfId)}
            onOpenChange={handleOpenChange}
            onEdit={handleEdit}
            onRequestDelete={handleRequestDelete}
            onLongPress={handleLongPress}
            onToggleSelect={handleToggleSelect}
          />
        ))}
      </div>

      <ExpenseCardMenuSheet
        open={Boolean(menuExpense) && !selectMode}
        title={menuExpense?.item?.trim() || menuExpense?.category}
        onClose={handleCloseMenu}
        onEdit={() => {
          if (!menuId) return
          handleEdit(menuId)
        }}
        onCopy={() => {
          if (!menuId) return
          onCopy?.(menuId)
        }}
        onSelect={() => {
          if (!menuId) return
          onEnterSelect?.(menuId)
        }}
        onDelete={() => {
          if (!menuId) return
          handleRequestDelete(menuId)
        }}
      />

      <CenterModal
        open={Boolean(confirmId) && !selectMode}
        title="删除这笔账单？"
        onClose={handleCloseConfirm}
        onConfirm={handleConfirmDelete}
        confirmLabel={deleting ? '删除中…' : '确认删除'}
        confirmDisabled={deleting}
        dismissible={!deleting}
        cancelLabel="取消"
      >
        <p className="px-5 py-3 text-center text-xs font-light text-mute-soft">
          删除后无法恢复
        </p>
      </CenterModal>
    </>
  )
}
