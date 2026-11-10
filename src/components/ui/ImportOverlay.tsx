/**
 * @file 全屏导入进度遮罩
 * @description 锁死交互；环形进度 + 实时计数，给大批量写入「刷刷刷」反馈。
 */
import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { registerModalDismiss } from '@/hooks/modalDismissGate'

type Props = {
  open: boolean
  /** 已成功写入条数 */
  progress: number
  /** 计划写入总条数；解析中可为 0 */
  total: number
  /** 进行中文案；缺省为账单导入文案 */
  message?: string
  /** 完成文案 */
  doneMessage?: string
  /** 总数未知时的解析文案 */
  parsingMessage?: string
}

const RING_R = 54
const RING_C = 2 * Math.PI * RING_R

/** @description 导入中全屏锁：环进度 + progress/total */
export default function ImportOverlay({
  open,
  progress,
  total,
  message = '正在为您同步账单，请稍候...',
  doneMessage = '同步完成',
  parsingMessage = '正在解析表格，请稍候...',
}: Props) {
  const ratio = useMemo(() => {
    if (total <= 0) return 0
    return Math.min(1, Math.max(0, progress / total))
  }, [progress, total])

  const dashOffset = RING_C * (1 - ratio)
  const labelTotal = total > 0 ? total : '…'
  const done = total > 0 && progress >= total
  const statusText = done
    ? doneMessage
    : total > 0
      ? message
      : parsingMessage

  // 导入中吞掉系统返回，禁止中途关掉遮罩
  useEffect(() => {
    if (!open) return
    return registerModalDismiss(() => {
      /* lock */
    })
  }, [open])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-paper/90 backdrop-blur-md"
      role="alertdialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={statusText}
      // 吞掉点击，锁死底层
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="mx-6 w-full max-w-[280px] rounded-3xl bg-white p-8 text-center shadow-paper-sm">
        <div className="relative mx-auto h-32 w-32">
          <svg
            className="h-full w-full -rotate-90"
            viewBox="0 0 128 128"
            aria-hidden="true"
          >
            <circle
              cx="64"
              cy="64"
              r={RING_R}
              fill="none"
              stroke="#e8e8e4"
              strokeWidth="8"
            />
            <circle
              cx="64"
              cy="64"
              r={RING_R}
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={RING_C}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 120ms linear',
              }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <p className="text-xl font-medium tabular-nums tracking-tight text-ink">
              {progress}
              <span className="mx-1 text-sm font-light text-mute">/</span>
              {labelTotal}
            </p>
          </div>
        </div>
        <p className="mt-5 text-[11px] font-light leading-relaxed text-mute">
          {statusText}
        </p>
      </div>
    </div>,
    document.body,
  )
}
