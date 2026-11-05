/**
 * @file 测试环境平铺水印
 * @description
 * 仅测试版渲染。用 DOM 文字平铺（不用 SVG data-URI），避免 Android WebView 中文不显示。
 * pointer-events-none，不挡点击。正式版不挂载。
 */
import { useEffect, useMemo, useState } from 'react'
import { resolveIsDevChannel } from '@/lib/devChannel'

const LABEL = '测试环境 DEV'
/** 行列间距（约 150px 量级） */
const CELL_W = 168
const CELL_H = 152
/** 铺满旋转后的视口，多铺一圈避免边角露白 */
const COLS = 8
const ROWS = 10

/**
 * @description 全屏极淡斜向水印
 */
export default function DevEnvWatermark() {
  const [show, setShow] = useState(false)
  const cells = useMemo(
    () => Array.from({ length: COLS * ROWS }, (_, index) => index),
    [],
  )

  useEffect(() => {
    let cancelled = false
    void resolveIsDevChannel().then((isDev) => {
      if (!cancelled) setShow(isDev)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (!show) return null

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[190] overflow-hidden"
    >
      <div
        className="absolute left-1/2 top-1/2 grid"
        style={{
          width: CELL_W * COLS,
          height: CELL_H * ROWS,
          gridTemplateColumns: `repeat(${COLS}, ${CELL_W}px)`,
          gridTemplateRows: `repeat(${ROWS}, ${CELL_H}px)`,
          transform: 'translate(-50%, -50%) rotate(-30deg)',
        }}
      >
        {cells.map((index) => (
          <span
            key={index}
            className="flex items-center justify-center text-[13px] font-light tracking-wide"
            style={{ color: 'rgba(55, 53, 47, 0.12)' }}
          >
            {LABEL}
          </span>
        ))}
      </div>
    </div>
  )
}
