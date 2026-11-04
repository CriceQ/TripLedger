/**
 * @file 居中确认弹窗（Portal）
 * @description
 * 全站通用居中 Dialog：遮罩 + 白底卡片 + 可选底栏。
 * 用 createPortal 挂到 body，避免被父级 overflow/transform 裁切。
 * `shown` 延迟一帧再淡入，是为了让 CSS transition 能播起来（直接 open 时部分机型无动画）。
 */
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

type CenterModalProps = {
  /** 是否打开；false 时整棵 Portal 不渲染 */
  open: boolean
  title?: string
  onClose: () => void
  /** 底栏取消；默认等同 onClose。点遮罩始终走 onClose */
  onCancel?: () => void
  onConfirm?: () => void
  confirmLabel?: string
  cancelLabel?: string
  confirmDisabled?: boolean
  showFooter?: boolean
  /** false 时隐藏取消/遮罩关闭/Escape（如强制配置服务器） */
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
 * @param props.open 开关
 * @param props.title 顶栏标题（浅灰居中）
 * @param props.onClose 关闭（遮罩 / Escape / 默认取消）
 * @param props.onConfirm 确认回调；未传则确认按钮禁用
 * @param props.dismissible 是否允许点遮罩与 Escape 关闭
 * @param props.maskBlur 是否启用遮罩模糊（性能敏感）
 * @param props.size 卡片宽度档位
 */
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

  // open→true 后下一帧再 setShown，触发 opacity transition；关闭立即复位
  useEffect(() => {
    if (!open) {
      setShown(false)
      return
    }
    const frame = window.requestAnimationFrame(() => setShown(true))
    return () => window.cancelAnimationFrame(frame)
  }, [open])

  // 可关闭时监听 Escape；依赖 onClose 以便父组件换回调后仍正确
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
        // lg 略收左右边距；default 用 7.5% 保持日系留白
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
        // 不可关闭：遮罩不可点，仍保留视觉变暗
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
        // 阻止冒泡到遮罩，避免点内容误关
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
