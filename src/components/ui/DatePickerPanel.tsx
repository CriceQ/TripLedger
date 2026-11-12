/**
 * @file DatePicker 居中弹层内容
 * @description 遮罩 + 卡片内 Header / 滚轮或网格；状态由父组件注入。
 */
import type { ReactNode } from 'react'
import DatePickerGrid, { type CalendarCell } from '@/components/ui/DatePickerGrid'
import DatePickerHeader from '@/components/ui/DatePickerHeader'
import DatePickerMonthWheel from '@/components/ui/DatePickerMonthWheel'

type TempParsed = { year: number; month: number; day: number } | null

type Props = {
  panelId: string
  shown: boolean
  headerLabel: string
  monthPickerOpen: boolean
  draftYear: string
  draftMonth: string
  yearOptions: { value: string; label: string }[]
  year: number
  month: number
  padMonth: (value: number) => string
  calendarCells: CalendarCell[]
  slideDirection: 'left' | 'right'
  tempParsed: TempParsed
  showFutureHint: boolean
  onClose: () => void
  onPrevMonth: () => void
  onNextMonth: () => void
  onToggleMonthPicker: () => void
  onYearChange: (next: string) => void
  onMonthChange: (next: string) => void
  onCancelMonthPicker: () => void
  onConfirmMonthPicker: () => void
  onSelectDay: (day: number) => void
  touchHandlers: {
    onTouchStart: React.TouchEventHandler
    onTouchMove: React.TouchEventHandler
    onTouchEnd: React.TouchEventHandler
    onTouchCancel: () => void
  }
  onConfirm: () => void
}

/** @description 日期弹层 Portal 内部 */
export default function DatePickerPanel({
  panelId,
  shown,
  headerLabel,
  monthPickerOpen,
  draftYear,
  draftMonth,
  yearOptions,
  year,
  month,
  padMonth,
  calendarCells,
  slideDirection,
  tempParsed,
  showFutureHint,
  onClose,
  onPrevMonth,
  onNextMonth,
  onToggleMonthPicker,
  onYearChange,
  onMonthChange,
  onCancelMonthPicker,
  onConfirmMonthPicker,
  onSelectDay,
  touchHandlers,
  onConfirm,
}: Props) {
  const footerHint: ReactNode = showFutureHint ? (
    <p className="px-1 pb-1 text-center text-[11px] font-light text-mute-soft">
      （预订/未来行程）
    </p>
  ) : null

  const footerActions = (
    <div className="mt-1 flex items-center justify-end gap-4 border-t border-[#eceae6] pt-1">
      <button
        type="button"
        className="min-h-11 px-3 text-sm font-light text-ink-soft transition-opacity active:opacity-60"
        onClick={onClose}
      >
        取消
      </button>
      <button
        type="button"
        className="min-h-11 px-3 text-sm font-medium text-ink transition-opacity active:opacity-60"
        onClick={onConfirm}
      >
        确定
      </button>
    </div>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-[5%]">
      <button
        type="button"
        aria-label="关闭"
        className={`absolute inset-0 bg-black/25 transition-opacity duration-300 ease-out ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />
      <div
        id={panelId}
        role="dialog"
        aria-modal="true"
        aria-label="选择日期"
        className={`relative z-10 w-[90%] max-w-sm max-h-[80vh] overflow-y-auto rounded-2xl border border-hairline/30 bg-paper p-4 shadow-[0_20px_50px_rgba(0,0,0,0.1)] transition-[opacity,transform] duration-300 ease-out will-change-transform scrollbar-hide ${
          shown ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        <DatePickerHeader
          headerLabel={headerLabel}
          monthPickerOpen={monthPickerOpen}
          onPrevMonth={onPrevMonth}
          onNextMonth={onNextMonth}
          onToggleMonthPicker={onToggleMonthPicker}
        />
        {monthPickerOpen ? (
          <DatePickerMonthWheel
            draftYear={draftYear}
            draftMonth={draftMonth}
            yearOptions={yearOptions}
            onYearChange={onYearChange}
            onMonthChange={onMonthChange}
            onCancel={onCancelMonthPicker}
            onConfirm={onConfirmMonthPicker}
          />
        ) : (
          <DatePickerGrid
            year={year}
            month={month}
            padMonth={padMonth}
            calendarCells={calendarCells}
            slideDirection={slideDirection}
            tempParsed={tempParsed}
            onSelectDay={onSelectDay}
            touchHandlers={touchHandlers}
            footerHint={footerHint}
            footerActions={footerActions}
          />
        )}
      </div>
    </div>
  )
}
