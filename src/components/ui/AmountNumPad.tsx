/**
 * @file 底部浮层金额数字键盘（实体按键 + 轻震动）
 * @description 退格支持长按清空：≥500ms 清金额并加重震动；短按仍只删一位。
 */
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { useOverlayPresence } from '@/hooks/useOverlayPresence'
import {
  applyAmountPadKey,
  type AmountPadKey,
} from '@/utils/amountNumPad'
import { lightImpact, mediumImpact } from '@/utils/haptics'

type Props = {
  open: boolean
  value: string
  onChange: (next: string) => void
  onClose: () => void
}

const GRID_KEYS: AmountPadKey[] = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '.',
  '0',
  'backspace',
]

/** 长按判定阈值：防误触，短于此仍走单次退格 */
const BACKSPACE_LONG_PRESS_MS = 500

const keyBase =
  'flex min-h-0 items-center justify-center rounded-2xl bg-paper text-[1.65rem] font-light text-ink-deep transition-all duration-100 active:scale-95 active:bg-line-soft'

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

/**
 * @description 退格键：短按删一位；长按清空整段金额，松开不再触发退格。
 */
function BackspaceKey({
  value,
  onChange,
}: {
  value: string
  onChange: (next: string) => void
}) {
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
    }, BACKSPACE_LONG_PRESS_MS)
  }

  /** @param commitShort 抬起时是否允许短按退格（滑出/取消则否） */
  function handlePointerEnd(commitShort: boolean) {
    const wasLong = longPressedRef.current
    clearTimer()
    if (wasLong) {
      // 长按已清空：吞掉随后的短按，避免清空后再删一位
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
      className={`${keyBase} h-[52px] touch-manipulation select-none`}
      onPointerDown={(event) => {
        // 仅主指针；避免多指重复开定时器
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

/** 金额专用数字键盘：遮罩点空白收起，完成键确认 */
export default function AmountNumPad({
  open,
  value,
  onChange,
  onClose,
}: Props) {
  const { mounted, shown } = useOverlayPresence(open)

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  useEffect(() => {
    if (!open) return
    return registerModalDismiss(onClose)
  }, [open, onClose])

  function pressKey(key: AmountPadKey) {
    void lightImpact()
    onChange(applyAmountPadKey(value, key))
  }

  function pressDone() {
    void lightImpact()
    onClose()
  }

  if (!mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <button
        type="button"
        aria-label="关闭数字键盘"
        className={`absolute inset-0 bg-ink/20 transition-opacity duration-200 ease-out ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="金额键盘"
        className={`relative z-10 w-full max-w-lg rounded-t-2xl bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.03)] transition-[opacity,transform] duration-200 ease-out will-change-transform ${
          shown
            ? 'translate-y-0 opacity-100'
            : 'translate-y-full opacity-0'
        }`}
        style={{
          paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        }}
        onClick={(event) => event.stopPropagation()}
      >
        {/* 四周留白 + 键距拉开，避免贴边发闷 */}
        <div className="mx-auto flex max-w-md flex-col gap-2.5 px-4 pb-1 pt-4">
          <div className="grid grid-cols-3 grid-rows-4 gap-2.5">
            {GRID_KEYS.map((key) =>
              key === 'backspace' ? (
                <BackspaceKey key={key} value={value} onChange={onChange} />
              ) : (
                <button
                  key={key}
                  type="button"
                  aria-label={key === '.' ? '小数点' : key}
                  className={`${keyBase} h-[52px]`}
                  onClick={() => pressKey(key)}
                >
                  {key}
                </button>
              ),
            )}
          </div>
          <button
            type="button"
            aria-label="完成"
            className="mt-0.5 flex h-11 w-full items-center justify-center rounded-2xl bg-ink text-sm font-light text-white transition-opacity duration-100 active:opacity-70"
            onClick={pressDone}
          >
            完成
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
