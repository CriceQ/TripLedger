/**
 * @file 居中操作菜单（类 ActionSheet）
 * @description
 * 打开瞬间手指仍在屏幕上时，松开可能立刻点到菜单项——用 INTERACT_DELAY_MS
 * 延迟可交互，吞掉「打开手势」的同一次 click。
 * 关闭：点遮罩 / Escape / 系统返回键（modalDismissGate）。无底部「取消」。
 */
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import { registerModalDismiss } from '@/hooks/modalDismissGate'

export type ActionSheetItem = {
  label: string
  onClick: () => void
  /** 危险操作（如删除）用浅红字 */
  danger?: boolean
}

type ActionSheetProps = {
  open: boolean
  title?: string
  actions: ActionSheetItem[]
  onClose: () => void
}

const INTERACT_DELAY_MS = 280

/**
 * @description 操作菜单弹层
 */
const EXIT_MS = 280

export default function ActionSheet({ open, title, actions, onClose }: ActionSheetProps) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  const interactiveRef = useRef(false)

  useEffect(() => {
    if (open) {
      interactiveRef.current = false
      setMounted(true)
      const frame = window.requestAnimationFrame(() => setShown(true))
      const timer = window.setTimeout(() => {
        interactiveRef.current = true
      }, INTERACT_DELAY_MS)
      return () => {
        window.cancelAnimationFrame(frame)
        window.clearTimeout(timer)
      }
    }
    setShown(false)
    interactiveRef.current = false
    const exitTimer = window.setTimeout(() => setMounted(false), EXIT_MS)
    return () => window.clearTimeout(exitTimer)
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

  useEffect(() => {
    if (!open) return
    return registerModalDismiss(onClose)
  }, [open, onClose])

  function guard(action: () => void) {
    if (!interactiveRef.current) return
    action()
  }

  if (!mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center px-[7.5%]">
      <button
        type="button"
        aria-label="关闭"
        className={`absolute inset-0 bg-[#4a5568]/30 transition-opacity duration-300 ease-out ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={() => guard(onClose)}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || '操作'}
        className={`relative z-10 w-full max-w-xs overflow-hidden rounded-2xl border border-[#d4d4cf]/80 bg-white transition-[opacity,transform] duration-300 ease-out ${
          shown ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        {title ? (
          <div className="border-b border-[#d4d4cf]/60 px-5 py-3">
            <p className="truncate text-center text-sm font-light text-[#787774]">{title}</p>
          </div>
        ) : null}
        <div className="flex flex-col pb-1">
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
      </div>
    </div>,
    document.body,
  )
}
