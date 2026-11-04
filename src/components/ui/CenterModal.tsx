/**
 * @file 居中确认弹窗（Portal）
 * @description
 * 全站通用居中 Dialog：遮罩 + 白底卡片 + 可选确认底栏（无「取消」按钮）。
 * 关闭：点遮罩 / Escape / 系统返回键（modalDismissGate）。
 */
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { registerModalDismiss } from '@/hooks/modalDismissGate'

type CenterModalProps = {
  /** 是否打开；false 时整棵 Portal 不渲染 */
  open: boolean
  title?: string
  onClose: () => void
  /** @deprecated 已废弃底部取消；保留字段以免旧调用报错 */
  onCancel?: () => void
  onConfirm?: () => void
  confirmLabel?: string
  /** @deprecated 已无取消按钮 */
  cancelLabel?: string
  confirmDisabled?: boolean
  showFooter?: boolean
  /** false 时隐藏遮罩关闭/Escape/返回键关闭（如强制配置服务器） */
  dismissible?: boolean
  /** 遮罩毛玻璃；默认关——Android WebView 上 backdrop-filter 很贵 */
  maskBlur?: boolean
  /** 允许内部下拉溢出卡片（时间滚轮等） */
  overflowVisible?: boolean
  /** lg 更宽，给滚轮选择器留空间 */
  size?: 'default' | 'lg'
  children: ReactNode
}

/**
 * @description 居中 Modal 容器
 */
export default function CenterModal({
  open,
  title,
  onClose,
  onConfirm,
  confirmLabel = '确定',
  confirmDisabled = false,
  showFooter = true,
  dismissible = true,
  maskBlur = false,
  overflowVisible = false,
  size = 'default',
  children,
}: CenterModalProps) {
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (!open) {
      setShown(false)
      return
    }
    const frame = window.requestAnimationFrame(() => setShown(true))
    return () => window.cancelAnimationFrame(frame)
  }, [open])

  useEffect(() => {
    if (!open || !dismissible) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose, dismissible])

  useEffect(() => {
    if (!open || !dismissible) return
    return registerModalDismiss(onClose)
  }, [open, dismissible, onClose])

  if (!open) return null

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center ${
        size === 'lg' ? 'px-4' : 'px-[7.5%]'
      }`}
    >
      {dismissible ? (
        <button
          type="button"
          aria-label="关闭"
          className={`absolute inset-0 bg-[#4a5568]/40 transition-opacity duration-300 ${
            maskBlur ? 'backdrop-blur-sm' : ''
          } ${shown ? 'opacity-100' : 'opacity-0'}`}
          onClick={onClose}
        />
      ) : (
        <div
          className={`absolute inset-0 bg-[#4a5568]/40 transition-opacity duration-300 ${
            maskBlur ? 'backdrop-blur-sm' : ''
          } ${shown ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || '对话框'}
        className={`relative z-10 w-full rounded-2xl border border-[#e8e8e3] bg-white shadow-[0_12px_40px_rgba(55,53,47,0.08)] transition-opacity duration-300 ${
          size === 'lg' ? 'max-w-md' : 'max-w-sm'
        } ${overflowVisible ? 'overflow-visible' : 'overflow-hidden'} ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        {title ? (
          <div className="px-5 pt-4 pb-1">
            <p className="text-center text-sm font-light text-[#787774]">{title}</p>
          </div>
        ) : null}
        <div className={overflowVisible ? 'overflow-visible' : undefined}>{children}</div>
        {showFooter ? (
          <div className="border-t border-[#d4d4cf]/60">
            <button
              type="button"
              className="min-h-11 w-full text-base font-light text-[#4a5568] disabled:text-[#9ca3af]"
              disabled={confirmDisabled || !onConfirm}
              onClick={() => onConfirm?.()}
            >
              {confirmLabel}
            </button>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
