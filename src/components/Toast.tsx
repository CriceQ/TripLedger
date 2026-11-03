import { useEffect, useRef, useState } from 'react'

type Listener = (message: string) => void

const listeners = new Set<Listener>()

/** Imperative toast used across login / settings / forms. */
export function showToast(message: string) {
  const text = message.trim()
  if (!text) return
  listeners.forEach((listener) => listener(text))
}

function isErrorToast(message: string) {
  return /失败|错误|无效|无法|不能|过期|请检查|请先|请输入|受限/.test(message)
}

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

export function ToastHost() {
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [toastShown, setToastShown] = useState(false)
  const toastMsgRef = useRef<string | null>(null)
  const toastShownRef = useRef(false)
  const hideTimer = useRef<number | null>(null)
  const clearTimer = useRef<number | null>(null)

  useEffect(() => {
    function show(text: string) {
      if (hideTimer.current != null) window.clearTimeout(hideTimer.current)
      if (clearTimer.current != null) window.clearTimeout(clearTimer.current)

      if (toastMsgRef.current === text && toastShownRef.current) {
        setToastShown(true)
      } else if (toastMsgRef.current === text) {
        toastShownRef.current = true
        setToastShown(true)
      } else {
        toastMsgRef.current = text
        toastShownRef.current = false
        setToastMsg(text)
        setToastShown(false)
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            toastShownRef.current = true
            setToastShown(true)
          })
        })
      }

      hideTimer.current = window.setTimeout(() => {
        toastShownRef.current = false
        setToastShown(false)
        clearTimer.current = window.setTimeout(() => {
          toastMsgRef.current = null
          setToastMsg(null)
        }, 300)
      }, 1800)
    }

    listeners.add(show)
    return () => {
      listeners.delete(show)
      if (hideTimer.current != null) window.clearTimeout(hideTimer.current)
      if (clearTimer.current != null) window.clearTimeout(clearTimer.current)
    }
  }, [])

  if (!toastMsg) return null

  const error = isErrorToast(toastMsg)

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[100] flex justify-center px-6"
      style={{
        top: 'calc(1rem + max(env(safe-area-inset-top, 0px), var(--sat, 0px)))',
      }}
    >
      <div
        role="status"
        className={`flex max-w-[min(100%,20rem)] items-center justify-center gap-2 rounded-full border border-[#d4d4cf]/30 bg-white px-4 py-2.5 text-[#4a5568] shadow-[0_8px_24px_rgba(55,53,47,0.08)] transition-all duration-300 ease-out ${
          toastShown ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0'
        }`}
      >
        <span className={error ? 'text-[#c4a0a0]' : 'text-[#7a8a9e]'}>
          <ToastIcon error={error} />
        </span>
        <p className="text-center text-sm font-light leading-snug">{toastMsg}</p>
      </div>
    </div>
  )
}
