/**
 * @file 单日日期选择（月历 + 年月滚轮）
 * @description
 * 表单选一天：触发条显示已存 ISO 日期，弹层 portal 到 body 居中。
 * 点日历只更新临时选中态；底部「取消 / 确定」才写回或关闭。
 * 子模块：Trigger / Panel / Header / Grid / MonthWheel / model / swipe hook。
 */
import { useEffect, useId, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useOverlayPresence } from '@/hooks/useOverlayPresence'
import { useDatePickerSwipe } from '@/hooks/useDatePickerSwipe'
import { buildCalendarCells } from '@/components/ui/DatePickerGrid'
import DatePickerPanel from '@/components/ui/DatePickerPanel'
import DatePickerTrigger from '@/components/ui/DatePickerTrigger'
import {
  buildYearOptions,
  clampYearMonth,
  pad,
  parseIsoDate,
  shiftMonth,
  toIso,
  todayCursor,
  yearBounds,
} from '@/components/ui/datePickerModel'

type DatePickerProps = {
  value: string
  onChange: (value: string) => void
  /** 历史预留。当前弹层固定居中，组件不读取此字段。 */
  align?: 'start' | 'end'
  /** line=下划线触发条；block=卡片内嵌、左图标无底线 */
  variant?: 'line' | 'block'
}

/**
 * @description 单日选择器。点日期只高亮临时态；确定才写回，取消丢弃。
 */
export default function DatePicker({
  value,
  onChange,
  variant = 'line',
}: DatePickerProps) {
  const isBlock = variant === 'block'
  const parsed = parseIsoDate(value)
  const [open, setOpen] = useState(false)
  const { mounted, shown } = useOverlayPresence(open)
  const [monthPickerOpen, setMonthPickerOpen] = useState(false)
  const [draftYear, setDraftYear] = useState(() => String(todayCursor().year))
  const [draftMonth, setDraftMonth] = useState(() => String(todayCursor().month))
  /** 弹层内临时选中的 YYYY-MM-DD；空串表示未选 / 已清 */
  const [tempDate, setTempDate] = useState(value)
  /** 日历当前渲染的年月（viewDate） */
  const [cursor, setCursor] = useState(() =>
    parsed ? clampYearMonth(parsed.year, parsed.month) : todayCursor(),
  )
  /** 切月方向：下月=left（网格从右滑入），上月=right（从左滑入） */
  const [slideDirection, setSlideDirection] = useState<'left' | 'right'>('left')
  const panelId = useId()
  const yearOptions = useMemo(buildYearOptions, [])
  const currentYear = yearBounds().now
  const tempParsed = parseIsoDate(tempDate)

  function goMonth(delta: number) {
    setSlideDirection(delta > 0 ? 'left' : 'right')
    setCursor((current) => {
      const next = shiftMonth(current.year, current.month, delta)
      return clampYearMonth(next.year, next.month)
    })
  }

  const { touchHandlers, consumeSwipeIfNeeded } = useDatePickerSwipe(goMonth)

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (monthPickerOpen) {
        setMonthPickerOpen(false)
        return
      }
      closeWithoutCommit()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, monthPickerOpen])

  function closeWithoutCommit() {
    setMonthPickerOpen(false)
    setOpen(false)
  }

  function openPanel() {
    const next = parsed
      ? clampYearMonth(parsed.year, parsed.month)
      : todayCursor()
    setCursor(next)
    setDraftYear(String(next.year))
    setDraftMonth(String(next.month))
    setTempDate(value)
    setMonthPickerOpen(false)
    setOpen(true)
  }

  function openMonthPicker() {
    const next = clampYearMonth(cursor.year, cursor.month)
    setDraftYear(String(next.year))
    setDraftMonth(String(next.month))
    setMonthPickerOpen(true)
  }

  /** 滚轮 / 确定：立刻把日历网格跳到对应年月 */
  function syncCursorFromDraft(yearStr: string, monthStr: string) {
    const nextYear = Number(yearStr)
    const nextMonth = Number(monthStr)
    if (!Number.isFinite(nextYear) || !Number.isFinite(nextMonth)) return
    setCursor(clampYearMonth(nextYear, nextMonth))
  }

  function confirmMonthPicker() {
    syncCursorFromDraft(draftYear, draftMonth)
    setMonthPickerOpen(false)
  }

  function handleDraftYearChange(next: string) {
    setDraftYear(next)
    syncCursorFromDraft(next, draftMonth)
  }

  function handleDraftMonthChange(next: string) {
    setDraftMonth(next)
    syncCursorFromDraft(draftYear, next)
  }

  function handleConfirm() {
    onChange(tempDate)
    closeWithoutCommit()
  }

  function selectDay(day: number) {
    if (consumeSwipeIfNeeded()) return
    setTempDate(toIso(year, month, day))
  }

  const year = cursor.year
  const month = cursor.month
  const calendarCells = useMemo(
    () => buildCalendarCells(year, month, shiftMonth),
    [year, month],
  )
  const headerLabel = monthPickerOpen
    ? `${draftYear}年${draftMonth}月`
    : `${year}年${month}月`

  return (
    <div className="relative block w-full min-w-0">
      <DatePickerTrigger
        isBlock={isBlock}
        open={open}
        panelId={panelId}
        displayText={parsed ? value : '选择日期'}
        hasValue={Boolean(parsed)}
        onToggle={() => (open ? closeWithoutCommit() : openPanel())}
      />
      {mounted
        ? createPortal(
            <DatePickerPanel
              panelId={panelId}
              shown={shown}
              headerLabel={headerLabel}
              monthPickerOpen={monthPickerOpen}
              draftYear={draftYear}
              draftMonth={draftMonth}
              yearOptions={yearOptions}
              year={year}
              month={month}
              padMonth={pad}
              calendarCells={calendarCells}
              slideDirection={slideDirection}
              tempParsed={tempParsed}
              showFutureHint={year > currentYear}
              onClose={closeWithoutCommit}
              onPrevMonth={() => goMonth(-1)}
              onNextMonth={() => goMonth(1)}
              onToggleMonthPicker={() =>
                monthPickerOpen ? setMonthPickerOpen(false) : openMonthPicker()
              }
              onYearChange={handleDraftYearChange}
              onMonthChange={handleDraftMonthChange}
              onCancelMonthPicker={() => setMonthPickerOpen(false)}
              onConfirmMonthPicker={confirmMonthPicker}
              onSelectDay={selectDay}
              touchHandlers={touchHandlers}
              onConfirm={handleConfirm}
            />,
            document.body,
          )
        : null}
    </div>
  )
}
