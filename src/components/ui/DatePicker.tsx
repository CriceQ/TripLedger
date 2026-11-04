/**
 * @file 单日日期选择（月历 + 年月滚轮）
 * @description
 * 表单选一天：触发条显示已存 ISO 日期，弹层 portal 到 body 居中，避开父级裁剪。
 * 点标题才打开年月滚轮，确定后才翻月；Escape 先关滚轮再关弹层。
 * 年份限在「今年 −15 ～ +2」，未来月只提示预订，不拦选日。
 */
import { WheelPicker, WheelPickerWrapper } from '@ncdai/react-wheel-picker'
import '@ncdai/react-wheel-picker/style.css'
import { useEffect, useId, useMemo, useState } from 'react'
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
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const month = index + 1
  return { value: String(month), label: `${month}月` }
})

/** @description 日、月补成两位，写回字符串才能保持 YYYY-MM-DD。 */
function pad(value: number) {
  return String(value).padStart(2, '0')
}

/**
 * @description 严格解析 YYYY-MM-DD。格式不对，或日历溢出（如 2 月 30 日），返回 null，避免静默滚到下个月。
 * @param value 表单里的日期字符串
 * @returns 合法年月日；否则 null
 */
function parseIsoDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  // 空串、占位文案都不是日期，调用方改显示「选择日期」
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
    // Date 会把非法日进位；对不上原数字说明不是真实日期
    return null
  }
  return { year, month, day }
}

/**
 * @description 月份加减。交给 Date 处理跨年进位（12 月 +1 变成次年 1 月）。
 * @param year 当前年
 * @param month 当前月，1–12
 * @param delta 前一月为 -1，后一月为 1
 * @returns 进位后的年与月
 */
function shiftMonth(year: number, month: number, delta: number) {
  const date = new Date(year, month - 1 + delta, 1)
  return { year: date.getFullYear(), month: date.getMonth() + 1 }
}

/**
 * @description 可选年份窗口：过去 15 年覆盖旧行程，未来 2 年够预订，再宽滚轮过长。
 * @returns min / max 闭区间，以及今年 now
 */
function yearBounds() {
  const now = new Date().getFullYear()
  // 15、2 是产品窗口，不是日历算法：旧账本与短期预订
  return { min: now - 15, max: now + 2, now }
}

/** @description 按年份窗口生成滚轮项，标签带「年」。 */
function buildYearOptions() {
  const { min, max } = yearBounds()
  return Array.from({ length: max - min + 1 }, (_, index) => {
    const year = min + index
    return { value: String(year), label: `${year}年` }
  })
}

/**
 * @description 把年月夹进窗口。月必须落在 1–12，年超出则贴边，避免滚轮对上空值。
 * @param year 待校正年
 * @param month 待校正月
 * @returns 窗口内的年与月
 */
function clampYearMonth(year: number, month: number) {
  const { min, max } = yearBounds()
  const safeYear = Math.min(max, Math.max(min, year))
  const safeMonth = Math.min(12, Math.max(1, month))
  return { year: safeYear, month: safeMonth }
}

/** @description 没有合法已存日期时，月历落在今天所在月，而不是年份列表的首尾。 */
function todayCursor() {
  const now = new Date()
  return clampYearMonth(now.getFullYear(), now.getMonth() + 1)
}

/**
 * @description 单日选择器。打开时优先回到已存日期所在月；选中某日立即写回并关闭。
 * @param props.value 已存 YYYY-MM-DD，空串或非法则视为未选
 * @param props.onChange 选中写回 ISO 日期，清除写回空串
 * @returns 下划线触发条；打开时 portal 出月历或年月滚轮
 */
export default function DatePicker({ value, onChange }: DatePickerProps) {
  const parsed = parseIsoDate(value)
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(false)
  const [monthPickerOpen, setMonthPickerOpen] = useState(false)
  const [draftYear, setDraftYear] = useState(() => String(todayCursor().year))
  const [draftMonth, setDraftMonth] = useState(() => String(todayCursor().month))
  // 已存日期优先；解析失败则今天，避免一打开就停在窗口边界年
  const [cursor, setCursor] = useState(() =>
    parsed ? clampYearMonth(parsed.year, parsed.month) : todayCursor(),
  )
  const panelId = useId()
  const yearOptions = useMemo(buildYearOptions, [])
  const currentYear = yearBounds().now

  // 先以 opacity-0 挂上，下一帧再 shown，淡入才有起点；关闭立刻收起，避免关着还在淡入
  useEffect(() => {
    if (!open) {
      setShown(false)
      return
    }
    const frame = window.requestAnimationFrame(() => setShown(true))
    return () => window.cancelAnimationFrame(frame)
  }, [open])

  // 年月滚轮叠在月历上：Escape 只关滚轮，再按一次才关整个弹层
  useEffect(() => {
    if (!open) return

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (monthPickerOpen) {
        setMonthPickerOpen(false)
        return
      }
      setOpen(false)
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, monthPickerOpen])

  function closeAll() {
    setMonthPickerOpen(false)
    setOpen(false)
  }

  function openPanel() {
    // 已存日期在年份窗口内时回到该月；非法或越界则落在今天，而不是滚轮列表的首尾
    const next = parsed
      ? clampYearMonth(parsed.year, parsed.month)
      : todayCursor()
    setCursor(next)
    setDraftYear(String(next.year))
    setDraftMonth(String(next.month))
    setMonthPickerOpen(false)
    setOpen(true)
  }

  function openMonthPicker() {
    const next = clampYearMonth(cursor.year, cursor.month)
    setDraftYear(String(next.year))
    setDraftMonth(String(next.month))
    setMonthPickerOpen(true)
  }

  function confirmMonthPicker() {
    const nextYear = Number(draftYear)
    const nextMonth = Number(draftMonth)
    // 滚轮值异常时不改月历，只关掉滚轮，避免光标变成 NaN
    if (Number.isFinite(nextYear) && Number.isFinite(nextMonth)) {
      setCursor(clampYearMonth(nextYear, nextMonth))
    }
    setMonthPickerOpen(false)
  }

  const year = cursor.year
  const month = cursor.month
  // Date 的月份从 0 起；传入 month、日为 0，得到本月最后一天
  const dayCount = new Date(year, month, 0).getDate()
  // getDay() 周日为 0；+6 再 %7 把周一调成第 0 列，与 WEEKDAYS 从「一」对齐
  const leading = (new Date(year, month - 1, 1).getDay() + 6) % 7

  return (
    <div className="relative block">
      <button
        type="button"
        className={`flex h-8 w-full min-w-0 items-center border-b bg-transparent px-0 py-1 pr-6 text-left text-sm font-light transition-colors duration-500 ease-in-out focus:outline-none ${
          open ? 'border-gray-400' : 'border-gray-200 focus:border-b-gray-400'
        } ${parsed ? 'text-[#37352f]' : 'text-[#9b9a97]'}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? closeAll() : openPanel())}
      >
        <span className="truncate">{parsed ? value : '选择日期'}</span>
      </button>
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
      {open
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-center justify-center px-[5%]">
              <button
                type="button"
                aria-label="关闭"
                className={`absolute inset-0 bg-black/25 transition-opacity duration-300 ${
                  shown ? 'opacity-100' : 'opacity-0'
                }`}
                onClick={closeAll}
              />
              <div
                id={panelId}
                role="dialog"
                aria-modal="true"
                aria-label="选择日期"
                className={`relative z-10 w-[90%] max-w-sm max-h-[80vh] overflow-y-auto rounded-2xl border border-[#d4d4cf]/60 bg-white p-4 shadow-[0_8px_24px_rgba(0,0,0,0.08)] transition-opacity duration-300 scrollbar-hide ${
                  shown ? 'opacity-100' : 'opacity-0'
                }`}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    className="flex min-h-11 min-w-11 items-center justify-center text-[#9ca3af] disabled:opacity-30"
                    aria-label="上个月"
                    disabled={monthPickerOpen}
                    onClick={() =>
                      setCursor((current) => shiftMonth(current.year, current.month, -1))
                    }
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
                    className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-light text-[#4a5568]"
                    aria-label="选择年月"
                    aria-expanded={monthPickerOpen}
                    onClick={() =>
                      monthPickerOpen ? setMonthPickerOpen(false) : openMonthPicker()
                    }
                  >
                    <span>
                      {monthPickerOpen
                        ? `${draftYear}年${draftMonth}月`
                        : `${year}年${month}月`}
                    </span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className={`h-3.5 w-3.5 text-[#9ca3af] transition-transform duration-200 ${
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
                    className="flex min-h-11 min-w-11 items-center justify-center text-[#9ca3af] disabled:opacity-30"
                    aria-label="下个月"
                    disabled={monthPickerOpen}
                    onClick={() =>
                      setCursor((current) => shiftMonth(current.year, current.month, 1))
                    }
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
                  <div className="bg-white pt-1">
                    <div className="grid grid-cols-2 px-2 pb-1">
                      <p className="text-center text-xs font-light text-[#9ca3af]">年份</p>
                      <p className="text-center text-xs font-light text-[#9ca3af]">月份</p>
                    </div>
                    <WheelPickerWrapper className="bg-white">
                      <WheelPicker
                        value={draftYear}
                        options={yearOptions}
                        visibleCount={WHEEL_VISIBLE_COUNT}
                        optionItemHeight={WHEEL_ITEM_HEIGHT}
                        onValueChange={setDraftYear}
                        classNames={wheelClassNames}
                      />
                      <WheelPicker
                        value={draftMonth}
                        options={MONTH_OPTIONS}
                        infinite
                        visibleCount={WHEEL_VISIBLE_COUNT}
                        optionItemHeight={WHEEL_ITEM_HEIGHT}
                        onValueChange={setDraftMonth}
                        classNames={wheelClassNames}
                      />
                    </WheelPickerWrapper>
                    <div className="mt-1 flex border-t border-[#d4d4cf]/60">
                      <button
                        type="button"
                        className="min-h-11 flex-1 text-base font-light text-[#787774]"
                        onClick={() => setMonthPickerOpen(false)}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="min-h-11 flex-1 text-base font-light text-[#4a5568]"
                        onClick={confirmMonthPicker}
                      >
                        确定
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-7">
                      {WEEKDAYS.map((weekday) => (
                        <span
                          key={weekday}
                          className="flex h-8 items-center justify-center text-xs font-light text-[#9ca3af]"
                        >
                          {weekday}
                        </span>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 pb-1">
                      {Array.from({ length: leading }, (_, index) => (
                        <span key={`blank-${index}`} />
                      ))}
                      {Array.from({ length: dayCount }, (_, index) => {
                        const day = index + 1
                        const selected =
                          parsed?.year === year &&
                          parsed.month === month &&
                          parsed.day === day
                        return (
                          <button
                            key={day}
                            type="button"
                            className={`flex min-h-11 items-center justify-center text-sm font-light ${
                              selected ? 'text-[#37352f]' : 'text-[#787774]'
                            }`}
                            onClick={() => {
                              onChange(`${year}-${pad(month)}-${pad(day)}`)
                              closeAll()
                            }}
                          >
                            {day}
                          </button>
                        )
                      })}
                    </div>
                    {year > currentYear ? (
                      <p className="px-1 pb-1 text-center text-[11px] font-light text-[#9ca3af]">
                        （预订/未来行程）
                      </p>
                    ) : null}
                    {parsed ? (
                      <button
                        type="button"
                        className="flex min-h-11 w-full items-center text-left text-base font-light text-[#9ca3af]"
                        onClick={() => {
                          onChange('')
                          closeAll()
                        }}
                      >
                        清除
                      </button>
                    ) : null}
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
