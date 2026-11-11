/**
 * @file 通用确认弹窗
 * @description
 * 基于 CenterModal：用 title / description / confirmText 覆盖账本等确认场景。
 * showFooter=false 时可塞自定义操作区（菜单、拦截提示），避免再拆碎片文件。
 */
import type { ReactNode } from 'react'
import CenterModal from '@/components/ui/CenterModal'

type ConfirmModalProps = {
  open: boolean
  title: string
  /** 主说明文案；无 children 时渲染默认段落 */
  description?: string
  /** 底栏确认文案；showFooter 为 false 时可省略 */
  confirmText?: string
  confirmDisabled?: boolean
  showFooter?: boolean
  dismissible?: boolean
  onClose: () => void
  onConfirm?: () => void
  /** 自定义内容（菜单按钮等）；与 description 可并存 */
  children?: ReactNode
}

/** @description 统一确认 / 轻量操作弹窗 */
export default function ConfirmModal({
  open,
  title,
  description,
  confirmText = '确定',
  confirmDisabled = false,
  showFooter = true,
  dismissible = true,
  onClose,
  onConfirm,
  children,
}: ConfirmModalProps) {
  return (
    <CenterModal
      open={open}
      title={title}
      onClose={onClose}
      onConfirm={onConfirm}
      confirmLabel={confirmText}
      confirmDisabled={confirmDisabled}
      showFooter={showFooter}
      dismissible={dismissible}
    >
      {description ? (
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-mute-soft">
          {description}
        </p>
      ) : null}
      {children}
    </CenterModal>
  )
}
