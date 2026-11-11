/**
 * @file 设置 · 快捷标签管理入口
 */
import { useState } from 'react'
import SettingsQuickTagsModal from '@/components/business/settings/SettingsQuickTagsModal'
import {
  ChevronIcon,
  QuickTagsIcon,
  RowIcon,
  labelClass,
  rowBorder,
  rowClass,
  trailingClass,
} from '@/components/business/settings/settingsShared'

/**
 * @description 偏好卡「快捷标签管理」行。
 */
export default function SettingsQuickTagsRow() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        className={`${rowClass} ${rowBorder}`}
        onClick={() => setOpen(true)}
      >
        <RowIcon>
          <QuickTagsIcon />
        </RowIcon>
        <span className={labelClass}>快捷标签管理</span>
        <span className={trailingClass}>
          自定义
          <ChevronIcon />
        </span>
      </button>
      <SettingsQuickTagsModal open={open} onClose={() => setOpen(false)} />
    </>
  )
}
