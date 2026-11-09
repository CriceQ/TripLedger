/**
 * @file 底部浮层金额数字键盘（实体按键 + 轻震动）
 */
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { useOverlayPresence } from '@/hooks/useOverlayPresence'
import {
  applyAmountPadKey,
  type AmountPadKey,
} from '@/utils/amountNumPad'
import { lightImpact } from '@/utils/haptics'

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

const keyBase =
  'flex min-h-0 items-center justify-center rounded-2xl bg-[#f8fafc] text-[1.65rem] font-light text-[#1e293b] transition-all duration-100 active:scale-95 active:bg-[#f1f5f9]'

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
        className={`absolute inset-0 bg-[#4a5568]/20 transition-opacity duration-300 ease-out ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="金额键盘"
        className={`relative z-10 w-full max-w-lg rounded-t-2xl bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.03)] transition-transform duration-300 ease-out will-change-transform ${
          shown ? 'translate-y-0' : 'translate-y-full'
        }`}
        style={{
          paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto flex max-w-md flex-col gap-1.5 px-3 pt-3">
          <div className="grid grid-cols-3 grid-rows-4 gap-1.5">
            {GRID_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                aria-label={
                  key === 'backspace' ? '退格' : key === '.' ? '小数点' : key
                }
                className={`${keyBase} h-[52px]`}
                onClick={() => pressKey(key)}
              >
                {key === 'backspace' ? <DeleteIcon /> : key}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="完成"
            className="flex h-11 w-full items-center justify-center rounded-2xl bg-[#4a5568] text-sm font-light text-white transition-opacity duration-100 active:opacity-70"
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
