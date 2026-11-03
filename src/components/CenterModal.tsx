import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

type CenterModalProps = {
  open: boolean
  title?: string
  onClose: () => void
  /** Footer cancel action; defaults to onClose. Mask always uses onClose. */
  onCancel?: () => void
  onConfirm?: () => void
  confirmLabel?: string
  cancelLabel?: string
  confirmDisabled?: boolean
  showFooter?: boolean
  /** Hide cancel / mask / Escape dismiss (e.g. forced setup). */
  dismissible?: boolean
  /** Soft blur on dim mask — off by default (expensive on Android WebView). */
  maskBlur?: boolean
  /** Allow nested dropdowns to paint outside the card. */
  overflowVisible?: boolean
  /** Wider sheet for roomy pickers (time / wheels). */
  size?: 'default' | 'lg'
  children: ReactNode
}

export default function CenterModal({
  open,
  title,
  onClose,
  onCancel,
  onConfirm,
  confirmLabel = '确定',
  cancelLabel = '取消',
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
        className={`relative z-10 w-full rounded-2xl border border-[#d4d4cf]/60 bg-white transition-opacity duration-300 ${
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
          <div className="flex border-t border-[#d4d4cf]/60">
            {dismissible ? (
              <button
                type="button"
                className="min-h-11 flex-1 text-base font-light text-[#787774]"
                onClick={() => (onCancel ?? onClose)()}
              >
                {cancelLabel}
              </button>
            ) : null}
            <button
              type="button"
              className="min-h-11 flex-1 text-base font-light text-[#4a5568] disabled:text-[#9ca3af]"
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
