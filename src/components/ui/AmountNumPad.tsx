/**
 * @file 底部浮层金额数字键盘（实体按键 + 轻震动）
 * @description 右侧一列为加减乘除。完成或收起时把算式收成金额。
 */
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import AmountPadBackspace from '@/components/ui/AmountPadBackspace'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { useOverlayPresence } from '@/hooks/useOverlayPresence'
import {
  applyAmountPadKey,
  evaluateAmountExpression,
  finalizeAmountExpression,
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
  '+',
  '4',
  '5',
  '6',
  '-',
  '7',
  '8',
  '9',
  '×',
  '.',
  '0',
  'backspace',
  '÷',
]

const KEY_LABEL: Partial<Record<AmountPadKey, string>> = {
  '.': '.',
  '+': '+',
  '-': '−',
  '×': '×',
  '÷': '÷',
}

const KEY_NAME: Partial<Record<AmountPadKey, string>> = {
  '.': '小数点',
  '+': '加',
  '-': '减',
  '×': '乘',
  '÷': '除',
}

const keyBase =
  'flex min-h-0 items-center justify-center rounded-2xl bg-paper text-2xl font-light text-ink-deep transition-all duration-100 active:scale-95 active:bg-line-soft'

/** 金额专用数字键盘：遮罩点空白收起，完成键确认 */
export default function AmountNumPad({
  open,
  value,
  onChange,
  onClose,
}: Props) {
  const { mounted, shown } = useOverlayPresence(open)
  const valueRef = useRef(value)
  const onChangeRef = useRef(onChange)
  const wasOpenRef = useRef(open)
  valueRef.current = value
  onChangeRef.current = onChange

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        pressDone()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, value, onChange, onClose])

  useEffect(() => {
    if (!open) return
    return registerModalDismiss(pressDone)
  }, [open, value, onChange, onClose])

  // 切币种或点到别的输入框时，父级会直接关掉键盘，这里把没按「完成」的算式收成金额
  useEffect(() => {
    const wasOpen = wasOpenRef.current
    wasOpenRef.current = open
    if (!wasOpen || open) return
    const raw = valueRef.current
    if (/[+\-×÷]/.test(raw) && evaluateAmountExpression(raw) == null) return
    const next = finalizeAmountExpression(raw)
    if (next !== raw) onChangeRef.current(next)
  }, [open])

  function pressKey(key: AmountPadKey) {
    void lightImpact()
    onChange(applyAmountPadKey(value, key))
  }

  /** 除以 0 这类算不出来的式子留在键盘上，不写进金额 */
  function expressionStuck(raw: string): boolean {
    if (!/[+\-×÷]/.test(raw)) return false
    return evaluateAmountExpression(raw) == null
  }

  function pressDone() {
    void lightImpact()
    const next = finalizeAmountExpression(value)
    if (expressionStuck(value)) return
    if (next !== value) onChange(next)
    onClose()
  }

  const running = /[+\-×÷]/.test(value) ? evaluateAmountExpression(value) : null

  if (!mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <button
        type="button"
        aria-label="关闭数字键盘"
        className={`absolute inset-0 bg-ink/20 transition-opacity duration-200 ease-out ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={pressDone}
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
          {running != null ? (
            <p className="pr-1 text-right text-sm font-light tabular-nums text-mute">
              = {finalizeAmountExpression(value)}
            </p>
          ) : null}
          <div className="grid grid-cols-4 gap-2">
            {GRID_KEYS.map((key) =>
              key === 'backspace' ? (
                <AmountPadBackspace key={key} value={value} onChange={onChange} />
              ) : (
                <button
                  key={key}
                  type="button"
                  aria-label={KEY_NAME[key] ?? key}
                  className={`${keyBase} h-12`}
                  onClick={() => pressKey(key)}
                >
                  {KEY_LABEL[key] ?? key}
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
