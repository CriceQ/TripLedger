/**
 * @file 全局轻提示
 * @description
 * `showToast` 为命令式 API，任意模块可调用；`ToastHost` 挂在 App 根部订阅。
 * 每次触发生成唯一 id 并作为 React key，强制重新挂载以完整重播入场动画。
 */
import { useEffect, useRef, useState } from 'react'

type Listener = (message: string) => void

const listeners = new Set<Listener>()

/**
 * @description 向所有已挂载的 ToastHost 广播一条文案；空串忽略
 * @param message 提示文案
 */
export function showToast(message: string) {
  const text = message.trim()
  if (!text) return
  listeners.forEach((listener) => listener(text))
}

/**
 * @description 启发式判断是否为错误类文案，决定图标颜色（无单独 error 参数，保持调用简单）
 */
function isErrorToast(message: string) {
  return /失败|错误|无效|无法|不能|过期|请检查|请先|请输入|受限/.test(message)
}

/** 成功勾 / 错误叹号图标 */
function ToastIcon({ error }: { error: boolean }) {
  if (error) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-3.5 w-3.5 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
      >
        <circle cx="12" cy="12" r="8.25" />
        <path d="M12 8v5" />
        <path d="M12 16.2h.01" />
      </svg>
    )
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5.5 12.5 10 17l8.5-9" />
    </svg>
  )
}

type ToastBubbleProps = {
  message: string
  onGone: () => void
}

/**
 * @description 单次 Toast 气泡：挂载后入场 → 停留 → 淡出 → 通知 Host 卸 DOM
 */
function ToastBubble({ message, onGone }: ToastBubbleProps) {
  const [shown, setShown] = useState(false)
  const onGoneRef = useRef(onGone)
  onGoneRef.current = onGone
  const error = isErrorToast(message)

  // key 强制重挂载时只跑一轮：入场 → 停留 → 淡出 → 卸 DOM；长文案多留一会
  useEffect(() => {
    let hideTimer: number | null = null
    let clearTimer: number | null = null
    let raf2 = 0
    const holdMs = message.length > 18 ? 3600 : 2200

    // 双 rAF：先提交「隐藏」帧再切显示，transition 才完整播放
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setShown(true)
        hideTimer = window.setTimeout(() => {
          setShown(false)
          // 300ms = CSS transition-all duration-300
          clearTimer = window.setTimeout(() => {
            onGoneRef.current()
          }, 300)
        }, holdMs)
      })
    })

    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      if (hideTimer != null) window.clearTimeout(hideTimer)
      if (clearTimer != null) window.clearTimeout(clearTimer)
    }
  }, [message])

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[100] flex justify-center px-6"
      style={{
        top: 'calc(1rem + max(env(safe-area-inset-top, 0px), var(--sat, 0px)))',
      }}
    >
      <div
        role="status"
        className={`flex max-w-[min(100%,22rem)] items-start justify-center gap-2 rounded-2xl border border-[#d4d4cf]/30 bg-white px-4 py-2.5 text-[#4a5568] shadow-[0_8px_24px_rgba(55,53,47,0.08)] transition-all duration-300 ease-out ${
          shown ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0'
        }`}
      >
        <span className={`mt-0.5 shrink-0 ${error ? 'text-[#c4a0a0]' : 'text-[#7a8a9e]'}`}>
          <ToastIcon error={error} />
        </span>
        <p className="text-left text-sm font-light leading-snug">{message}</p>
      </div>
    </div>
  )
}

/**
 * @description
 * Toast 宿主：每次 showToast 分配唯一 id，用 key 强制重新挂载气泡以重播入场动画。
 */
export function ToastHost() {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null)
  const seqRef = useRef(0)

  useEffect(() => {
    function show(text: string) {
      seqRef.current += 1
      setToast({ id: seqRef.current, message: text })
    }

    listeners.add(show)
    return () => {
      listeners.delete(show)
    }
  }, [])

  if (!toast) return null

  return (
    <ToastBubble
      key={toast.id}
      message={toast.message}
      onGone={() => {
        setToast((current) => (current?.id === toast.id ? null : current))
      }}
    />
  )
}
