/**
 * @file 列表多选顶栏与底部删除条（账本风极简复用）
 */
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import CenterModal from '@/components/ui/CenterModal'

type SelectModeHeaderProps = {
  selectedCount: number
  allSelected: boolean
  onCancel: () => void
  onToggleSelectAll: () => void
  /** 详情页等已有顶栏容器时可不加 safe-area */
  withSafeArea?: boolean
  className?: string
}

/**
 * @description 多选顶栏：左取消 · 中已选数量 · 右全选
 */
export function SelectModeHeader({
  selectedCount,
  allSelected,
  onCancel,
  onToggleSelectAll,
  withSafeArea = true,
  className = '',
}: SelectModeHeaderProps) {
  return (
    <header
      className={`z-40 flex w-full shrink-0 items-center justify-between gap-3 bg-[#f5f5f4] px-6 pb-2 ${className}`}
      style={
        withSafeArea
          ? { paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }
          : undefined
      }
    >
      <button
        type="button"
        className="shrink-0 px-1 text-sm font-light text-[#787774] transition-opacity active:opacity-60"
        onClick={onCancel}
      >
        取消
      </button>
      <h1 className="min-w-0 flex-1 text-center font-sans text-lg font-extralight tracking-wide text-[#4a5568]">
        已选择 {selectedCount} 项
      </h1>
      <button
        type="button"
        className="shrink-0 px-1 text-sm font-light text-[#7a8a9e] transition-opacity active:opacity-60"
        onClick={onToggleSelectAll}
      >
        {allSelected ? '取消全选' : '全选'}
      </button>
    </header>
  )
}

type SelectModeDeleteBarProps = {
  disabled: boolean
  deleting: boolean
  onDelete: () => void
  /** 有底栏时抬高；详情页无底栏则贴安全区 */
  aboveBottomNav?: boolean
  label?: string
}

/**
 * @description 底部固定「删除所选」。
 * 经 Portal 挂到 body，避免 PullToRefresh / 滚动容器的 transform 把 fixed 钉在列表中间。
 */
export function SelectModeDeleteBar({
  disabled,
  deleting,
  onDelete,
  aboveBottomNav = true,
  label = '删除所选',
}: SelectModeDeleteBarProps) {
  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 z-50"
      style={{
        // TabBar h-16(4rem) + 底部安全区；详情页无底栏时只留安全区
        bottom: aboveBottomNav
          ? 'calc(4rem + max(env(safe-area-inset-bottom), var(--sab, 0px)))'
          : 'max(env(safe-area-inset-bottom), var(--sab, 0px))',
      }}
    >
      <div className="bg-gradient-to-t from-[#fafaf8] via-[#fafaf8]/90 to-transparent px-5 pb-4 pt-2">
        <button
          type="button"
          className="pointer-events-auto mx-auto flex w-full max-w-lg items-center justify-center rounded-xl bg-[#e57373] py-3.5 text-sm font-medium text-white shadow-[0_8px_24px_rgba(229,115,115,0.35)] transition-opacity active:opacity-80 disabled:opacity-45"
          disabled={disabled || deleting}
          onClick={onDelete}
        >
          {deleting ? '删除中…' : label}
        </button>
      </div>
    </div>,
    document.body,
  )
}

type BatchDeleteConfirmProps = {
  open: boolean
  title: string
  children: ReactNode
  deleting: boolean
  confirmDisabled: boolean
  confirmLabel?: string
  onClose: () => void
  onConfirm: () => void
}

/** 批量删除二次确认（文案由调用方传入） */
export function BatchDeleteConfirmModal({
  open,
  title,
  children,
  deleting,
  confirmDisabled,
  confirmLabel = '确认删除',
  onClose,
  onConfirm,
}: BatchDeleteConfirmProps) {
  return (
    <CenterModal
      open={open}
      title={title}
      onClose={() => {
        if (deleting) return
        onClose()
      }}
      onConfirm={onConfirm}
      confirmLabel={deleting ? '删除中…' : confirmLabel}
      cancelLabel="取消"
      confirmDisabled={confirmDisabled}
    >
      {children}
    </CenterModal>
  )
}

/** 精致小圆勾选（叠在卡片边缘，不挤占排版） */
export function SelectCheckCircle({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border shadow-[0_1px_4px_rgba(0,0,0,0.12)] transition-all duration-200 ${
        checked
          ? 'border-[#4a5568] bg-[#4a5568] text-white'
          : 'border-[#c8cdd3] bg-white text-transparent'
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.5}>
        <path d="M5.5 12.5 10 17l8.5-9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}
