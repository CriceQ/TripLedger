/**
 * @file 账单卡片长按菜单
 * @description 编辑 / 复制为新账单 / 多选 / 删除。
 */
import ActionSheet from '@/components/ui/ActionSheet'
import {
  CheckSquareIcon,
  CopyIcon,
  PencilIcon,
  TrashIcon,
} from '@/components/layout/icons'

type ExpenseCardMenuSheetProps = {
  open: boolean
  title?: string
  onClose: () => void
  onEdit: () => void
  onCopy: () => void
  onSelect: () => void
  onDelete: () => void
}

/** @description 明细列表长按：编辑、复制、多选、删除 */
export default function ExpenseCardMenuSheet({
  open,
  title,
  onClose,
  onEdit,
  onCopy,
  onSelect,
  onDelete,
}: ExpenseCardMenuSheetProps) {
  return (
    <ActionSheet
      open={open}
      title={title}
      onClose={onClose}
      actions={[
        {
          label: '编辑',
          icon: <PencilIcon />,
          onClick: onEdit,
        },
        {
          label: '复制为新账单',
          icon: <CopyIcon />,
          onClick: onCopy,
        },
        {
          label: '多选',
          icon: <CheckSquareIcon />,
          onClick: onSelect,
        },
        {
          label: '删除',
          icon: <TrashIcon />,
          danger: true,
          onClick: onDelete,
        },
      ]}
    />
  )
}
