/**
 * @file 底部操作菜单（类 ActionSheet）
 * @description
 * 打开瞬间手指仍在屏幕上时，松开可能立刻点到菜单项——用 INTERACT_DELAY_MS
 * 延迟可交互，吞掉「打开手势」的同一次 click。
 * 关闭：点遮罩 / Escape / 系统返回键（modalDismissGate）。无 Emoji，图标为纯线框 SVG。
 */
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { registerModalDismiss } from '@/hooks/modalDismissGate'

export type ActionSheetItem = {
  label: string
  onClick: () => void
  /** 左侧线框图标（w-5 h-5） */
  icon?: ReactNode
  /** 危险操作（如删除）用浅红字与图标色 */
  danger?: boolean
}

type ActionSheetProps = {
  open: boolean
  title?: string
  actions: ActionSheetItem[]
  onClose: () => void
}

const INTERACT_DELAY_MS = 280
const EXIT_MS = 280

/**
 * @description 底部操作菜单弹层
 */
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
    <div className="fixed inset-0 z-50 flex items-end justify-center">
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
        className={`relative z-10 w-full max-w-lg overflow-hidden rounded-t-2xl bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.08)] transition-transform duration-300 ease-out ${
          shown ? 'translate-y-0' : 'translate-y-full'
        }`}
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        onClick={(event) => event.stopPropagation()}
      >
        {title ? (
          <div className="border-b border-gray-100 px-5 py-3">
            <p className="truncate text-center text-sm font-light text-[#787774]">{title}</p>
          </div>
        ) : null}
        <div className="flex flex-col">
          {actions.map((action, index) => {
            const isLast = index === actions.length - 1
            return (
              <button
                key={action.label}
                type="button"
                className={`flex w-full items-center gap-3 px-5 py-3.5 text-left text-base font-light transition-opacity active:opacity-70 ${
                  isLast ? '' : 'border-b border-gray-100'
                } ${action.danger ? 'text-[#e8a0a8]' : 'text-[#4a5568]'}`}
                onClick={() =>
                  guard(() => {
                    onClose()
                    action.onClick()
                  })
                }
              >
                {action.icon ? (
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center ${
                      action.danger ? 'text-[#e8a0a8]' : 'text-[#4a5568]'
                    }`}
                  >
                    {action.icon}
                  </span>
                ) : null}
                <span className="min-w-0 flex-1">{action.label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>,
    document.body,
  )
}
