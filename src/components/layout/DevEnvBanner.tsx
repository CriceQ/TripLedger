/**
 * @file 测试环境顶栏防呆条
 * @description 仅测试版渲染；正式版不挂载。识别逻辑见 lib/devChannel。
 */
import { useEffect, useState } from 'react'
import { resolveIsDevChannel } from '@/lib/devChannel'

/**
 * @description 全宽极细提示条：浅橘底 + 小字。固定叠在最顶（含状态栏区）。
 */
export default function DevEnvBanner() {
  const [show, setShow] = useState(false)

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
      className="pointer-events-none fixed inset-x-0 top-0 z-[200] bg-[#ffedd5] pt-[var(--sat,0px)]"
      role="status"
      aria-label="测试环境"
    >
      <p className="py-[3px] text-center text-[10px] font-light leading-none tracking-wide text-[#9a3412]">
        测试环境 · 仅限调试
      </p>
    </div>
  )
}
