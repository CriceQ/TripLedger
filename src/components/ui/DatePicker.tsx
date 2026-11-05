/**
 * @file 单日日期选择（月历 + 年月滚轮）
 * @description
 * 表单选一天：触发条显示已存 ISO 日期，弹层 portal 到 body 居中。
 * 点日历只更新临时选中态；底部「取消 / 确定」才写回或关闭。
 * 顶部只显示「YYYY年MM月」；滚轮改年月立刻同步日历；网格支持左右滑切换月份。
 */
import { WheelPicker, WheelPickerWrapper } from '@ncdai/react-wheel-picker'
import '@ncdai/react-wheel-picker/style.css'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { TouchEvent as ReactTouchEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  WHEEL_ITEM_HEIGHT,
  WHEEL_VISIBLE_COUNT,
  wheelClassNames,
} from './wheelStyles'

type DatePickerProps = {
  value: string
  onChange: (value: string) => void
  /** 历史预留。当前弹层固定居中，组件不读取此字段。 */
  align?: 'start' | 'end'
  /** line=下划线触发条；block=卡片内嵌、左图标无底线 */
  variant?: 'line' | 'block'
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

/** 固定 6 行 × 7 列，避免 5/6 行切换时弹窗高度跳动 */
const CALENDAR_CELLS = 42
/**
 * 行高锁定：6 × min-h-11(44) + 5 × gap-y-3(12) = 324，换月不抖。
 * 周一为第 0 列；5 / 6 列为周六 / 周日。
 */
const CALENDAR_GRID_HEIGHT_CLASS = 'h-[324px] gap-y-3'
const WEEKEND_COL = new Set([5, 6])

/** 横向滑动阈值（px）；且横向须 ≥ 纵向 × 该系数，才算切月 */
const SWIPE_MIN_DX = 50
const SWIPE_AXIS_RATIO = 1.5

type CalendarCell = {
  day: number
  inMonth: boolean
  year: number
  month: number
}

/**
 * @description 始终生成 42 格：上月尾 + 当月 + 下月头，撑满 6 行。
 */
function buildCalendarCells(year: number, month: number): CalendarCell[] {
  const dayCount = new Date(year, month, 0).getDate()
  const leading = (new Date(year, month - 1, 1).getDay() + 6) % 7
  const prev = shiftMonth(year, month, -1)
  const next = shiftMonth(year, month, 1)
  const prevDayCount = new Date(prev.year, prev.month, 0).getDate()

  const cells: CalendarCell[] = []
  for (let index = 0; index < leading; index++) {
    cells.push({
      day: prevDayCount - leading + 1 + index,
      inMonth: false,
      year: prev.year,
      month: prev.month,
    })
  }
  for (let day = 1; day <= dayCount; day++) {
    cells.push({ day, inMonth: true, year, month })
  }
  let nextDay = 1
  while (cells.length < CALENDAR_CELLS) {
    cells.push({
      day: nextDay,
      inMonth: false,
      year: next.year,
      month: next.month,
    })
    nextDay += 1
  }
  return cells
}

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const month = index + 1
  return { value: String(month), label: `${month}月` }
})

/** @description 日、月补成两位，写回字符串才能保持 YYYY-MM-DD。 */
function pad(value: number) {
  return String(value).padStart(2, '0')
}

/**
 * @description 严格解析 YYYY-MM-DD。格式不对或日历溢出返回 null。
 */
function parseIsoDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return { year, month, day }
}

function toIso(year: number, month: number, day: number) {
  return `${year}-${pad(month)}-${pad(day)}`
}

function shiftMonth(year: number, month: number, delta: number) {
  const date = new Date(year, month - 1 + delta, 1)
  return { year: date.getFullYear(), month: date.getMonth() + 1 }
}

function yearBounds() {
  const now = new Date().getFullYear()
  return { min: now - 15, max: now + 2, now }
}

function buildYearOptions() {
  const { min, max } = yearBounds()
  return Array.from({ length: max - min + 1 }, (_, index) => {
    const year = min + index
    return { value: String(year), label: `${year}年` }
  })
}

function clampYearMonth(year: number, month: number) {
  const { min, max } = yearBounds()
  const safeYear = Math.min(max, Math.max(min, year))
  const safeMonth = Math.min(12, Math.max(1, month))
  return { year: safeYear, month: safeMonth }
}

function todayCursor() {
  const now = new Date()
  return clampYearMonth(now.getFullYear(), now.getMonth() + 1)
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
  const [shown, setShown] = useState(false)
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

  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  /** 本次触摸已判定为切月滑动，吞掉随后的日期点击 */
  const swipeConsumedRef = useRef(false)

  useEffect(() => {
    if (!open) {
      setShown(false)
      return
    }
    const frame = window.requestAnimationFrame(() => setShown(true))
    return () => window.cancelAnimationFrame(frame)
  }, [open])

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

  function goMonth(delta: number) {
    // 下个月 → left（内容从右侧入场）；上个月 → right
    setSlideDirection(delta > 0 ? 'left' : 'right')
    setCursor((current) => {
      const next = shiftMonth(current.year, current.month, delta)
      return clampYearMonth(next.year, next.month)
    })
  }

  function onGridTouchStart(event: ReactTouchEvent) {
    const touch = event.touches[0]
    if (!touch) return
    touchStartRef.current = { x: touch.clientX, y: touch.clientY }
    swipeConsumedRef.current = false
  }

  function onGridTouchMove(event: ReactTouchEvent) {
    const start = touchStartRef.current
    const touch = event.touches[0]
    if (!start || !touch) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (
      Math.abs(dx) >= SWIPE_MIN_DX &&
      Math.abs(dx) >= Math.abs(dy) * SWIPE_AXIS_RATIO
    ) {
      // 已构成横滑：阻止浏览器跟手滚动干扰
      if (event.cancelable) event.preventDefault()
    }
  }

  function onGridTouchEnd(event: ReactTouchEvent) {
    const start = touchStartRef.current
    touchStartRef.current = null
    const touch = event.changedTouches[0]
    if (!start || !touch) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) < SWIPE_MIN_DX) return
    if (Math.abs(dx) < Math.abs(dy) * SWIPE_AXIS_RATIO) return
    swipeConsumedRef.current = true
    // 左滑 → 下月；右滑 → 上月
    goMonth(dx < 0 ? 1 : -1)
  }

  function selectDay(day: number) {
    if (swipeConsumedRef.current) {
      swipeConsumedRef.current = false
      return
    }
    setTempDate(toIso(year, month, day))
  }

  const year = cursor.year
  const month = cursor.month
  const calendarCells = useMemo(
    () => buildCalendarCells(year, month),
    [year, month],
  )
  // 顶部只显示年月，与网格高亮日解耦；未选日时仍跟当前视图年月
  const headerLabel = monthPickerOpen
    ? `${draftYear}年${draftMonth}月`
    : `${year}年${month}月`

  return (
    <div className="relative block w-full min-w-0">
      <button
        type="button"
        className={
          isBlock
            ? `flex min-h-11 w-full min-w-0 items-center gap-1.5 bg-transparent px-3 py-2.5 text-left text-sm font-light focus:outline-none active:opacity-70 ${
                parsed ? 'text-[#37352f]' : 'text-[#9b9a97]'
              }`
            : `flex h-8 w-full min-w-0 items-center border-b bg-transparent px-0 py-1 pr-6 text-left text-sm font-light transition-colors duration-500 ease-in-out focus:outline-none ${
                open ? 'border-gray-400' : 'border-gray-200 focus:border-b-gray-400'
              } ${parsed ? 'text-[#37352f]' : 'text-[#9b9a97]'}`
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? closeWithoutCommit() : openPanel())}
      >
        {isBlock ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 shrink-0 text-[#94a3b8]"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <rect x="4" y="5" width="16" height="14" rx="1.5" />
            <path d="M8 3.5v3M16 3.5v3M4 10h16" strokeLinecap="round" />
          </svg>
        ) : null}
        <span className="min-w-0 truncate">{parsed ? value : '选择日期'}</span>
      </button>
      {isBlock ? null : (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <rect x="4" y="5" width="16" height="14" rx="1.5" />
          <path d="M8 3.5v3M16 3.5v3M4 10h16" strokeLinecap="round" />
        </svg>
      )}
      {open
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-center justify-center px-[5%]">
              <button
                type="button"
                aria-label="关闭"
                className={`absolute inset-0 bg-black/25 transition-opacity duration-300 ${
                  shown ? 'opacity-100' : 'opacity-0'
                }`}
                onClick={closeWithoutCommit}
              />
              <div
                id={panelId}
                role="dialog"
                aria-modal="true"
                aria-label="选择日期"
                className={`relative z-10 w-[90%] max-w-sm max-h-[80vh] overflow-y-auto rounded-2xl border border-[#d4d4cf]/30 bg-[#fcfbf9] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.1)] transition-opacity duration-300 scrollbar-hide ${
                  shown ? 'opacity-100' : 'opacity-0'
                }`}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-full p-2 text-[#9ca3af] transition-colors hover:bg-black/5 active:bg-black/10 disabled:opacity-30"
                    aria-label="上个月"
                    disabled={monthPickerOpen}
                    onClick={() => goMonth(-1)}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.5}
                    >
                      <path d="M14 7l-5 5 5 5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="inline-flex max-w-[12rem] items-center gap-1 rounded-full bg-[#f3f4f6] px-3 py-1.5 text-sm font-light text-[#4a5568] transition-colors active:bg-[#e8eaed]"
                    aria-label="选择年月"
                    aria-expanded={monthPickerOpen}
                    onClick={() =>
                      monthPickerOpen ? setMonthPickerOpen(false) : openMonthPicker()
                    }
                  >
                    <span className="truncate">{headerLabel}</span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className={`h-3.5 w-3.5 shrink-0 text-[#9ca3af] transition-transform duration-200 ${
                        monthPickerOpen ? 'rotate-180' : ''
                      }`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.5}
                    >
                      <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-full p-2 text-[#9ca3af] transition-colors hover:bg-black/5 active:bg-black/10 disabled:opacity-30"
                    aria-label="下个月"
                    disabled={monthPickerOpen}
                    onClick={() => goMonth(1)}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.5}
                    >
                      <path d="M10 7l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>

                {monthPickerOpen ? (
                  <div className="pt-1">
                    <div className="grid grid-cols-2 px-2 pb-1">
                      <p className="text-center text-xs font-light text-[#9ca3af]">年份</p>
                      <p className="text-center text-xs font-light text-[#9ca3af]">月份</p>
                    </div>
                    <WheelPickerWrapper className="bg-transparent">
                      <WheelPicker
                        value={draftYear}
                        options={yearOptions}
                        visibleCount={WHEEL_VISIBLE_COUNT}
                        optionItemHeight={WHEEL_ITEM_HEIGHT}
                        onValueChange={handleDraftYearChange}
                        classNames={wheelClassNames}
                      />
                      <WheelPicker
                        value={draftMonth}
                        options={MONTH_OPTIONS}
                        infinite
                        visibleCount={WHEEL_VISIBLE_COUNT}
                        optionItemHeight={WHEEL_ITEM_HEIGHT}
                        onValueChange={handleDraftMonthChange}
                        classNames={wheelClassNames}
                      />
                    </WheelPickerWrapper>
                    <div className="mt-1 flex gap-4 border-t border-[#d4d4cf]/40">
                      <button
                        type="button"
                        className="min-h-11 flex-1 text-base font-light text-[#7a8a9e]"
                        onClick={() => setMonthPickerOpen(false)}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="min-h-11 flex-1 text-base font-medium text-[#4a5568]"
                        onClick={confirmMonthPicker}
                      >
                        确定
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div
                      className="touch-pan-y select-none"
                      onTouchStart={onGridTouchStart}
                      onTouchMove={onGridTouchMove}
                      onTouchEnd={onGridTouchEnd}
                      onTouchCancel={() => {
                        touchStartRef.current = null
                      }}
                    >
                      <div className="grid grid-cols-7">
                        {WEEKDAYS.map((weekday, index) => (
                          <span
                            key={weekday}
                            className={`flex h-8 items-center justify-center text-xs font-light ${
                              WEEKEND_COL.has(index)
                                ? 'text-[#d4a0a0]'
                                : 'text-[#9ca3af]'
                            }`}
                          >
                            {weekday}
                          </span>
                        ))}
                      </div>
                      <div
                        key={`${year}-${pad(month)}`}
                        className={`grid ${CALENDAR_GRID_HEIGHT_CLASS} grid-cols-7 content-start overflow-hidden pb-1 ${
                          slideDirection === 'left'
                            ? 'animate-[slideInRight_0.3s_ease-out]'
                            : 'animate-[slideInLeft_0.3s_ease-out]'
                        }`}
                      >
                        {calendarCells.map((cell, index) => {
                          const weekend = WEEKEND_COL.has(index % 7)
                          if (!cell.inMonth) {
                            return (
                              <span
                                key={`pad-${index}`}
                                className="flex min-h-11 items-center justify-center text-sm font-light text-[#cbd5e1]"
                                aria-hidden="true"
                              >
                                <span className="flex h-9 w-9 items-center justify-center">
                                  {cell.day}
                                </span>
                              </span>
                            )
                          }
                          const selected =
                            tempParsed?.year === cell.year &&
                            tempParsed.month === cell.month &&
                            tempParsed.day === cell.day
                          return (
                            <button
                              key={`day-${cell.day}`}
                              type="button"
                              className={`flex min-h-11 items-center justify-center text-sm ${
                                selected
                                  ? 'font-medium text-white'
                                  : weekend
                                    ? 'font-light text-[#d4a0a0]'
                                    : 'font-light text-[#4a5568]'
                              }`}
                              onClick={() => selectDay(cell.day)}
                            >
                              <span
                                className={`flex h-9 w-9 items-center justify-center rounded-full ${
                                  selected
                                    ? 'bg-gradient-to-b from-[#5a6578] to-[#4a5568] shadow-[0_4px_12px_rgba(74,85,104,0.28)] ring-4 ring-[#4a5568]/10'
                                    : ''
                                }`}
                              >
                                {cell.day}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    {year > currentYear ? (
                      <p className="px-1 pb-1 text-center text-[11px] font-light text-[#9ca3af]">
                        （预订/未来行程）
                      </p>
                    ) : null}
                    <div className="mt-1 flex items-center justify-end gap-4 border-t border-[#eceae6] pt-1">
                      <button
                        type="button"
                        className="min-h-11 px-3 text-sm font-light text-[#7a8a9e] transition-opacity active:opacity-60"
                        onClick={closeWithoutCommit}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="min-h-11 px-3 text-sm font-medium text-[#4a5568] transition-opacity active:opacity-60"
                        onClick={handleConfirm}
                      >
                        确定
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
