/**
 * @file 日常账本 · 单月日历热力图
 * @description 小巧半透明方块；选中日摘要放大 + soft-enter 反馈。
 */
import { useMemo, useState } from 'react'
import {
  WEEKDAY_LABELS,
  buildDailyExpenseHeatmap,
  buildMonthCells,
  formatHeatDayLabel,
  formatHeatDayParts,
  heatAmountTextClass,
  heatCellClass,
  localTodayIso,
  toIsoDay,
} from '@/components/business/summary/dailyHeatmapModel'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import type { Expense } from '@/types'
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'

type Props = {
  expenses: Expense[]
  /** 列表按日筛选 ISO；空 = 未筛 */
  selectedDay: string
  onSelectDay: (isoDay: string) => void
  /** 嵌在汇总卡内时去掉外层厚卡片 */
  embedded?: boolean
}

/** @description 日系极简单月日历热力图 */
export default function DailyHeatmap({
  expenses,
  selectedDay,
  onSelectDay,
  embedded = false,
}: Props) {
  const currencyMode = useCurrencyDisplayMode()
  const data = useMemo(() => buildDailyExpenseHeatmap(expenses), [expenses])

  const [viewYear, setViewYear] = useState(data.initialYear)
  const [viewMonth, setViewMonth] = useState(data.initialMonth)

  const cells = useMemo(
    () => buildMonthCells(viewYear, viewMonth),
    [viewYear, viewMonth],
  )

  const today = localTodayIso()
  const todayInView = today.startsWith(
    `${viewYear}-${String(viewMonth).padStart(2, '0')}-`,
  )
  const defaultFocus = todayInView
    ? today
    : toIsoDay(viewYear, viewMonth, 1)
  const displayDay = selectedDay || defaultFocus
  const dayTotal = data.byDay[displayDay] ?? 0
  const amountText = formatAmountWithCurrency(
    dayTotal,
    data.currency,
    currencyMode,
  )
  const dayParts = formatHeatDayParts(displayDay)

  function shiftMonth(delta: number) {
    const cursor = new Date(viewYear, viewMonth - 1 + delta, 1)
    setViewYear(cursor.getFullYear())
    setViewMonth(cursor.getMonth() + 1)
  }

  const shell = embedded
    ? 'px-0 py-1'
    : 'rounded-2xl border border-[#e5e7eb] bg-[#fdfdfc] px-2 py-3 shadow-[0_2px_10px_rgba(0,0,0,0.04)]'

  return (
    <section
      className={shell}
      data-summary-interactive
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
    >
      {/* 月份切换 + 选中日摘要（强化反馈） */}
      <div className="mb-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="上个月"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#94a3b8] transition-opacity active:opacity-60"
            onClick={() => shiftMonth(-1)}
          >
            ‹
          </button>
          <p className="text-[12px] font-light tracking-wide text-[#64748b]">
            {viewYear}年{viewMonth}月
          </p>
          <button
            type="button"
            aria-label="下个月"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#94a3b8] transition-opacity active:opacity-60"
            onClick={() => shiftMonth(1)}
          >
            ›
          </button>
        </div>

        <p
          key={displayDay}
          className="soft-enter flex items-baseline justify-center gap-1.5 text-center tabular-nums"
        >
          {dayParts ? (
            <>
              <span className="text-sm font-medium text-[#1e293b]">
                {dayParts.monthText}
                <span className="text-base tracking-tight">
                  {dayParts.dayText}
                </span>
              </span>
              <span className="text-sm font-medium text-[#cbd5e1]">·</span>
              <span
                className={`text-sm font-medium ${heatAmountTextClass(dayTotal)}`}
              >
                支出 {amountText}
              </span>
            </>
          ) : (
            <span className="text-sm font-medium text-[#1e293b]">
              {formatHeatDayLabel(displayDay)} · 支出 {amountText}
            </span>
          )}
        </p>
      </div>

      {/* 通栏 7 列均分：方块居中落在各自列内，右侧不留空带 */}
      <div className="w-full">
        <div className="mb-1.5 grid w-full grid-cols-7 justify-items-center gap-y-1.5">
          {WEEKDAY_LABELS.map((label) => (
            <p
              key={label}
              className="flex h-4 w-7 items-center justify-center text-[9px] font-light text-[#d1d5db]"
            >
              {label}
            </p>
          ))}
        </div>

        <div className="grid w-full grid-cols-7 justify-items-center gap-y-2">
          {cells.map((day, index) => {
            if (day == null) {
              return <div key={`pad-${index}`} className="h-7 w-7" />
            }
            const iso = toIsoDay(viewYear, viewMonth, day)
            const amount = data.byDay[iso] ?? 0
            const selected = selectedDay === iso
            return (
              <button
                key={iso}
                type="button"
                aria-label={`${formatHeatDayLabel(iso)} 支出 ${amount}`}
                className={`flex h-7 w-7 items-center justify-center rounded-md text-[9px] font-medium tabular-nums transition-transform duration-150 active:opacity-80 ${heatCellClass(amount)} ${
                  selected ? 'scale-110 ring-1 ring-[#d1d5db]' : ''
                }`}
                onClick={() => onSelectDay(iso)}
              >
                {day}
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
