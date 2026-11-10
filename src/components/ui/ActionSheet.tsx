/**
 * @file 底部操作菜单（类 ActionSheet）
 * @description
 * 打开瞬间手指仍在屏幕上时，松开可能立刻点到菜单项——用 INTERACT_DELAY_MS
 * 延迟可交互，吞掉「打开手势」的同一次 click。
 * 关闭：点遮罩 / Escape / 系统返回键（modalDismissGate）。无 Emoji，图标为纯线框 SVG。
 * UI：拖拽条 + 弱化标题 + 小号图标，贴近 iOS / 微信底栏质感。
 */
import { createPortal } from 'react-dom'
import { useEffect, useRef, type ReactNode } from 'react'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { OVERLAY_EXIT_MS, useOverlayPresence } from '@/hooks/useOverlayPresence'

export type ActionSheetItem = {
  label: string
  onClick: () => void
  /** 左侧线框图标；外层统一缩到约 18px */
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

const INTERACT_DELAY_MS = OVERLAY_EXIT_MS

/**
 * @description 底部操作菜单弹层：遮罩淡入 + 面板自下而上滑入。
 */
export default function ActionSheet({ open, title, actions, onClose }: ActionSheetProps) {
  const { mounted, shown } = useOverlayPresence(open)
  const interactiveRef = useRef(false)

  useEffect(() => {
    if (!open) {
      interactiveRef.current = false
      return
    }
    interactiveRef.current = false
    const timer = window.setTimeout(() => {
      interactiveRef.current = true
    }, INTERACT_DELAY_MS)
    return () => window.clearTimeout(timer)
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
        className={`absolute inset-0 bg-ink/30 transition-opacity duration-200 ease-out ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={() => guard(onClose)}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || '操作'}
        className={`relative z-10 w-full max-w-lg overflow-hidden rounded-t-2xl bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.08)] transition-[opacity,transform] duration-200 ease-out will-change-transform ${
          shown
            ? 'translate-y-0 opacity-100'
            : 'translate-y-full opacity-0'
        }`}
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1" aria-hidden="true">
          <span className="h-1 w-8 rounded-full bg-gray-200" />
        </div>
        {title ? (
          <p className="truncate px-5 pb-2.5 pt-1 text-center text-xs font-light text-mute">
            {title}
          </p>
        ) : (
          <div className="h-1" aria-hidden="true" />
        )}
        <div className="flex flex-col border-t border-line-soft">
          {actions.map((action, index) => {
            const isLast = index === actions.length - 1
            return (
              <button
                key={action.label}
                type="button"
                className={`flex w-full items-center gap-3 px-5 py-3.5 text-left text-sm font-light transition-[transform,opacity] active:scale-[0.99] active:opacity-70 ${
                  isLast ? '' : 'border-b border-line-soft'
                } ${action.danger ? 'text-[#e8a0a8]' : 'text-ink'}`}
                onClick={() =>
                  guard(() => {
                    // 先执行动作再关闭：避免关闭回调抢先 resolve/清状态，导致动作拿不到上下文
                    action.onClick()
                    onClose()
                  })
                }
              >
                {action.icon ? (
                  <span
                    className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center [&>svg]:h-full [&>svg]:w-full ${
                      action.danger ? 'text-[#e8a0a8]' : 'text-ink'
                    }`}
                  >
                    {action.icon}
                  </span>
                ) : null}
                <span className="min-w-0 flex-1 leading-none">{action.label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>,
    document.body,
  )
}
