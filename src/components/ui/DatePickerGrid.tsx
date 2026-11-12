/**
 * @file 日期选择弹层 · 月历网格
 * @description 固定 42 格渲染 + 星期行；切月动画类由父传入，触控手势仍由父绑定。
 */
import type { ReactNode } from 'react'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']
/** 固定 6 行 × 7 列，避免 5/6 行切换时弹窗高度跳动 */
export const CALENDAR_CELLS = 42
/**
 * 行高锁定：6 × min-h-11(44) + 5 × gap-y-3(12) = 324，换月不抖。
 * 周一为第 0 列；5 / 6 列为周六 / 周日。
 */
const CALENDAR_GRID_HEIGHT_CLASS = 'h-[324px] gap-y-3'
const WEEKEND_COL = new Set([5, 6])

export type CalendarCell = {
  day: number
  inMonth: boolean
  year: number
  month: number
}

type TempParsed = { year: number; month: number; day: number } | null

type Props = {
  year: number
  month: number
  padMonth: (value: number) => string
  calendarCells: CalendarCell[]
  slideDirection: 'left' | 'right'
  tempParsed: TempParsed
  onSelectDay: (day: number) => void
  /** 触控容器外包，由父注入 start/move/end */
  touchHandlers: {
    onTouchStart: React.TouchEventHandler
    onTouchMove: React.TouchEventHandler
    onTouchEnd: React.TouchEventHandler
    onTouchCancel: () => void
  }
  footerHint?: ReactNode
  footerActions: ReactNode
}

/**
 * @description 始终生成 42 格：上月尾 + 当月 + 下月头，撑满 6 行。
 */
export function buildCalendarCells(
  year: number,
  month: number,
  shiftMonth: (y: number, m: number, delta: number) => { year: number; month: number },
): CalendarCell[] {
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

/** @description 星期行 + 42 日格 + 底部提示/操作槽 */
export default function DatePickerGrid({
  year,
  month,
  padMonth,
  calendarCells,
  slideDirection,
  tempParsed,
  onSelectDay,
  touchHandlers,
  footerHint,
  footerActions,
}: Props) {
  return (
    <>
      <div
        className="touch-pan-y select-none"
        onTouchStart={touchHandlers.onTouchStart}
        onTouchMove={touchHandlers.onTouchMove}
        onTouchEnd={touchHandlers.onTouchEnd}
        onTouchCancel={touchHandlers.onTouchCancel}
      >
        <div className="grid grid-cols-7">
          {WEEKDAYS.map((weekday, index) => (
            <span
              key={weekday}
              className={`flex h-8 items-center justify-center text-xs font-light ${
                WEEKEND_COL.has(index) ? 'text-[#d4a0a0]' : 'text-mute-soft'
              }`}
            >
              {weekday}
            </span>
          ))}
        </div>
        <div
          key={`${year}-${padMonth(month)}`}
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
                  className="flex min-h-11 items-center justify-center text-sm font-light text-mute"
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
                      : 'font-light text-ink'
                }`}
                onClick={() => onSelectDay(cell.day)}
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${
                    selected
                      ? 'bg-gradient-to-b from-ink to-ink shadow-[0_4px_12px_rgba(74,85,104,0.28)] ring-4 ring-ink/10'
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
      {footerHint}
      {footerActions}
    </>
  )
}
