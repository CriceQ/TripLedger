/**
 * @file 日常流水 · 单月滚轮选择底部面板
 * @description 仅年+月；确认后回写整月区间。
 */
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { WheelPicker, WheelPickerWrapper } from '@ncdai/react-wheel-picker'
import {
  WHEEL_ITEM_HEIGHT,
  wheelClassNames,
} from '@/components/ui/wheelStyles'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { OVERLAY_EXIT_MS, useOverlayPresence } from '@/hooks/useOverlayPresence'
import {
  buildDateRangeYearOptions,
  parseIsoDay,
  rangeForYearMonth,
  type DateRange,
} from '@/utils/dailyLedger'
import { formatMonthKeyLabel, toMonthKey } from '@/utils/dailyFlow'

type Props = {
  open: boolean
  /** 当前选中月的任意一日（取年月） */
  value: DateRange
  onClose: () => void
  onChange: (next: DateRange) => void
}

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const month = index + 1
  return { value: String(month), label: `${month}月` }
})

const VISIBLE = 8

/** @description 流水页单月选择 */
export default function DailyMonthWheelSheet({
  open,
  value,
  onClose,
  onChange,
}: Props) {
  const { mounted, shown } = useOverlayPresence(open)
  const initial = parseIsoDay(value.start)
  const [year, setYear] = useState(
    String(initial?.year ?? new Date().getFullYear()),
  )
  const [month, setMonth] = useState(
    String(initial?.month ?? new Date().getMonth() + 1),
  )
  const yearOptions = useMemo(
    () => buildDateRangeYearOptions(new Date(), undefined, Number(year)),
    [year],
  )

  useEffect(() => {
    if (!open) return
    const parsed = parseIsoDay(value.start)
    setYear(String(parsed?.year ?? new Date().getFullYear()))
    setMonth(String(parsed?.month ?? new Date().getMonth() + 1))
  }, [open, value.start])

  useEffect(() => {
    if (!open) return
    return registerModalDismiss(onClose)
  }, [open, onClose])

  if (!mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label="关闭"
        className={`absolute inset-0 bg-ink/30 transition-opacity duration-200 ease-out ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="选择月份"
        className={`relative z-10 w-full max-w-lg rounded-t-2xl bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_30px_rgba(15,23,42,0.08)] transition-[opacity,transform] duration-200 ease-out ${
          shown
            ? 'translate-y-0 opacity-100'
            : 'translate-y-full opacity-0'
        }`}
        style={{ transitionDuration: `${OVERLAY_EXIT_MS}ms` }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
        <p className="mb-3 text-center text-sm font-light text-mute-warm">
          选择月份 ·{' '}
          {formatMonthKeyLabel(toMonthKey(Number(year), Number(month)))}
        </p>
        <div className="grid grid-cols-2 px-1">
          <p className="text-center text-[11px] font-light text-mute-soft">年</p>
          <p className="text-center text-[11px] font-light text-mute-soft">月</p>
        </div>
        <WheelPickerWrapper className="bg-transparent">
          <WheelPicker
            value={year}
            options={yearOptions}
            visibleCount={VISIBLE}
            optionItemHeight={WHEEL_ITEM_HEIGHT}
            onValueChange={setYear}
            classNames={wheelClassNames}
          />
          <WheelPicker
            value={month}
            options={MONTH_OPTIONS}
            visibleCount={VISIBLE}
            optionItemHeight={WHEEL_ITEM_HEIGHT}
            onValueChange={setMonth}
            classNames={wheelClassNames}
          />
        </WheelPickerWrapper>
        <button
          type="button"
          className="mt-3 min-h-11 w-full rounded-xl bg-ink text-sm font-light text-white transition-opacity active:opacity-80"
          onClick={() => {
            onChange(rangeForYearMonth(Number(year), Number(month)))
            onClose()
          }}
        >
          确定
        </button>
      </div>
    </div>,
    document.body,
  )
}
