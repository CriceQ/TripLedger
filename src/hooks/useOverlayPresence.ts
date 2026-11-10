/**
 * @file Portal 遮罩入场 / 退场
 * @description
 * 先挂载（shown=false），双 rAF 后再 shown=true，确保浏览器先画出起始态再做 CSS transition。
 * 单 rAF 常在首帧绘制前就把 shown 置 true，导致底部菜单 / 居中弹窗「闪现」。
 */
import { useEffect, useState } from 'react'

/** 与弹窗 CSS `duration-200` 对齐，退场平滑淡出后再卸载 */
export const OVERLAY_EXIT_MS = 200

/**
 * @param open 外层开关
 * @param exitMs 关闭后延迟卸载，默认 200ms
 */
export function useOverlayPresence(open: boolean, exitMs = OVERLAY_EXIT_MS) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (open) {
      setMounted(true)
      setShown(false)
      let innerId = 0
      const outerId = window.requestAnimationFrame(() => {
        innerId = window.requestAnimationFrame(() => {
          setShown(true)
        })
      })
      return () => {
        window.cancelAnimationFrame(outerId)
        window.cancelAnimationFrame(innerId)
      }
    }

    setShown(false)
    const timer = window.setTimeout(() => setMounted(false), exitMs)
    return () => window.clearTimeout(timer)
  }, [open, exitMs])

  return { mounted, shown }
}
