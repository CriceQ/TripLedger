/**
 * @file 删除账本 · 全屏模拟进度遮罩
 * @description
 * 极细环形进度 + 中间「已删/总数」跳动数字；分阶段极小文案。
 * 进度由外层模拟驱动（服务端级联删除无真实进度）。
 */
import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { registerModalDismiss } from '@/hooks/modalDismissGate'

type Props = {
  open: boolean
  /** 已模拟删除条数 */
  progress: number
  /** 账本账单总数 */
  total: number
}

const RING_R = 54
const RING_C = 2 * Math.PI * RING_R

/** @description 按进度比例切换仪式感文案 */
function stageMessage(ratio: number, done: boolean): string {
  if (done) return '账本已清空'
  if (ratio < 0.3) return '正在清理历史流水...'
  if (ratio < 0.7) return '正在解除共享关联...'
  return '正在销毁账本数据...'
}

/** @description 删除账本全屏锁：细环 + 跳动计数 */
export default function DeleteLedgerOverlay({ open, progress, total }: Props) {
  const safeTotal = Math.max(0, total)
  const safeProgress = Math.min(safeTotal, Math.max(0, progress))
  const ratio = useMemo(() => {
    if (safeTotal <= 0) return 0
    return Math.min(1, safeProgress / safeTotal)
  }, [safeProgress, safeTotal])

  const dashOffset = RING_C * (1 - ratio)
  const done = safeTotal > 0 && safeProgress >= safeTotal
  const message = stageMessage(ratio, done)

  useEffect(() => {
    if (!open) return
    return registerModalDismiss(() => {
      /* 删除中禁止返回关闭 */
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
        <div className="relative mx-auto h-36 w-36">
          <svg
            className="h-full w-full -rotate-90"
            viewBox="0 0 128 128"
            aria-hidden="true"
          >
            {/* 底轨 */}
            <circle
              cx="64"
              cy="64"
              r={RING_R}
              fill="none"
              stroke="#e8e8e4"
              strokeWidth="2"
            />
            {/* 进度槽：过渡跟随时钟平滑 */}
            <circle
              cx="64"
              cy="64"
              r={RING_R}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray={RING_C}
              strokeDashoffset={dashOffset}
              style={{
                transition: done
                  ? 'stroke-dashoffset 180ms ease-out'
                  : 'stroke-dashoffset 80ms linear',
              }}
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center px-3">
            <p className="text-2xl font-light tabular-nums tracking-tight text-ink-deep">
              {safeProgress}
              <span className="mx-1 text-base font-light text-mute">/</span>
              {safeTotal}
            </p>
          </div>
        </div>
        <p className="mt-5 text-[11px] font-light leading-relaxed text-mute">
          {message}
        </p>
      </div>
    </div>,
    document.body,
  )
}
