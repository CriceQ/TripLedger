/**
 * @file 金额键盘退格键
 * @description 短按删一位；按住超过 500ms 清空整段算式。
 */
import { useEffect, useRef } from 'react'
import { applyAmountPadKey } from '@/utils/amountNumPad'
import { lightImpact, mediumImpact } from '@/utils/haptics'

const LONG_PRESS_MS = 500

const keyClass =
  'flex h-12 min-h-0 touch-manipulation select-none items-center justify-center rounded-2xl bg-paper text-2xl font-light text-ink-deep transition-all duration-100 active:scale-95 active:bg-line-soft'

function DeleteIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
      <path d="m18 9-6 6" />
      <path d="m12 9 6 6" />
    </svg>
  )
}

type Props = {
  value: string
  onChange: (next: string) => void
}

/** @description 退格：短按删一位，长按清空 */
export default function AmountPadBackspace({ value, onChange }: Props) {
  const timerRef = useRef<number | null>(null)
  const longPressedRef = useRef(false)
  const valueRef = useRef(value)
  valueRef.current = value

  function clearTimer() {
    if (timerRef.current == null) return
    window.clearTimeout(timerRef.current)
    timerRef.current = null
  }

  useEffect(() => () => clearTimer(), [])

  function handlePointerDown() {
    longPressedRef.current = false
    clearTimer()
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      longPressedRef.current = true
      void mediumImpact()
      onChange('')
    }, LONG_PRESS_MS)
  }

  function handlePointerEnd(commitShort: boolean) {
    const wasLong = longPressedRef.current
    clearTimer()
    if (wasLong) {
      longPressedRef.current = false
      return
    }
    if (!commitShort) return
    void lightImpact()
    onChange(applyAmountPadKey(valueRef.current, 'backspace'))
  }

  return (
    <button
      type="button"
      aria-label="退格，长按清空"
      className={keyClass}
      onPointerDown={(event) => {
        if (!event.isPrimary) return
        handlePointerDown()
      }}
      onPointerUp={(event) => {
        if (!event.isPrimary) return
        handlePointerEnd(true)
      }}
      onPointerCancel={() => handlePointerEnd(false)}
      onPointerLeave={() => handlePointerEnd(false)}
      onContextMenu={(event) => event.preventDefault()}
    >
      <DeleteIcon />
    </button>
  )
}
