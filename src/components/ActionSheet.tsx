import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'

export type ActionSheetItem = {
  label: string
  onClick: () => void
  danger?: boolean
}

type ActionSheetProps = {
  open: boolean
  title?: string
  actions: ActionSheetItem[]
  onClose: () => void
}

/** Ignore the release-click that opened this sheet under the finger. */
const INTERACT_DELAY_MS = 280

export default function ActionSheet({ open, title, actions, onClose }: ActionSheetProps) {
  const [shown, setShown] = useState(false)
  const interactiveRef = useRef(false)

  useEffect(() => {
    if (!open) {
      setShown(false)
      interactiveRef.current = false
      return
    }
    interactiveRef.current = false
    const frame = window.requestAnimationFrame(() => setShown(true))
    const timer = window.setTimeout(() => {
      interactiveRef.current = true
    }, INTERACT_DELAY_MS)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  function guard(action: () => void) {
    if (!interactiveRef.current) return
    action()
  }

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center px-[7.5%]">
      <button
        type="button"
        aria-label="关闭"
        className={`absolute inset-0 bg-[#4a5568]/30 transition-opacity duration-300 ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={() => guard(onClose)}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || '操作'}
        className={`relative z-10 w-full max-w-xs overflow-hidden rounded-2xl border border-[#d4d4cf]/80 bg-white transition-all duration-300 ${
          shown ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        {title ? (
          <div className="border-b border-[#d4d4cf]/60 px-5 py-3">
            <p className="truncate text-center text-sm font-light text-[#787774]">{title}</p>
          </div>
        ) : null}
        <div className="flex flex-col">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className={`min-h-12 border-b border-[#d4d4cf]/60 text-base font-light last:border-b-0 ${
                action.danger ? 'text-[#e8a0a8]' : 'text-[#4a5568]'
              }`}
              onClick={() => guard(() => action.onClick())}
            >
              {action.label}
            </button>
          ))}
        </div>
        <div className="border-t border-[#d4d4cf]/60">
          <button
            type="button"
            className="min-h-11 w-full text-base font-light text-[#787774]"
            onClick={() => guard(onClose)}
          >
            取消
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
