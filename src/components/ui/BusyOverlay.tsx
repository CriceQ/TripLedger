/**
 * @file 全屏忙碌遮罩（删除 / 清理等）
 * @description 锁死交互；细线旋转圈 + 短文案。导入进度请用 ImportOverlay。
 */
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { registerModalDismiss } from '@/hooks/modalDismissGate'

type Props = {
  open: boolean
  /** 卡片内提示文案 */
  message?: string
}

/** @description 全屏 Loading 锁：旋转圈 + 文案 */
export default function BusyOverlay({
  open,
  message = '正在清理数据，请稍候...',
}: Props) {
  useEffect(() => {
    if (!open) return
    return registerModalDismiss(() => {
      /* 忙碌中禁止返回关闭 */
    })
  }, [open])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-paper/90 backdrop-blur-md"
      role="alertdialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={message}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="mx-6 w-full max-w-[280px] rounded-3xl bg-white p-8 text-center shadow-paper-sm">
        <div
          className="mx-auto h-12 w-12 rounded-full border-2 border-line border-t-ink animate-spin"
          aria-hidden="true"
        />
        <p className="mt-5 text-[11px] font-light leading-relaxed text-mute">
          {message}
        </p>
      </div>
    </div>,
    document.body,
  )
}
