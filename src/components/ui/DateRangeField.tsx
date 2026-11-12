// size-exempt: 区间触发条与双日历弹层状态一体，硬拆易 props 钻孔
/**
 * @file 日期区间字段（草稿日历，确认后才写回）
 * @description
 * 筛选不要手滑就改条件：面板里先选起点再选终点，点确认才 onChange。
 * 点外部或 Escape 丢掉草稿。周从一开始，配色跟账本灰黑调对齐。
 */
import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { DayPicker } from 'react-day-picker'
import type { ChevronProps, DateRange } from 'react-day-picker'
import { zhCN } from 'react-day-picker/locale'
import 'react-day-picker/style.css'

type DateRangeFieldProps = {
  /** 区间起点 YYYY-MM-DD；空串表示未选。 */
  from: string
  /** 区间终点 YYYY-MM-DD。 */
  to: string
  onChange: (from: string, to: string) => void
}

/**
 * 覆盖 react-day-picker CSS 变量，使区间日历与账本灰黑调一致；
 * 日格高度 40px、日按钮 36px，兼顾触控与面板紧凑；
 * 导航 44px 对齐最小触控热区；区外日期透明度 0.45，弱化邻月但不消失。
 */
const calendarStyle = {
  '--rdp-accent-color': '#37352f',
  '--rdp-accent-background-color': 'rgb(55 53 47 / 0.08)',
  '--rdp-selected-border': '0px solid transparent',
  '--rdp-day_button-border': '1px solid transparent',
  '--rdp-range_start-color': '#37352f',
  '--rdp-range_end-color': '#37352f',
  '--rdp-range_start-date-background-color': 'rgb(55 53 47 / 0.1)',
  '--rdp-range_end-date-background-color': 'rgb(55 53 47 / 0.1)',
  '--rdp-range_middle-background-color': 'rgb(55 53 47 / 0.05)',
  '--rdp-range_middle-color': '#37352f',
  '--rdp-today-color': '#37352f',
  '--rdp-day-height': '40px',
  '--rdp-day-width': 'auto',
  '--rdp-day_button-height': '36px',
  '--rdp-day_button-width': '36px',
  '--rdp-weekday-opacity': '1',
  '--rdp-nav_button-height': '44px',
  '--rdp-nav_button-width': '44px',
  '--rdp-nav-height': '44px',
  '--rdp-outside-opacity': '0.45',
} as CSSProperties

/**
 * @description 严格解析 YYYY-MM-DD 为本地 Date；非法或日历溢出日（如 2/30）返回 undefined，避免静默滚到下月。
 * @param value 已确认或草稿里的日期串
 * @returns 本地 Date；无法解析时 undefined
 */
function parseIso(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return undefined
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return undefined
  }
  return date
}

/**
 * @description Date → YYYY-MM-DD（本地时区，不用 toISOString 以免 UTC 错日）。
 * @param date 日历点中的本地日期
 * @returns 本地日历日的 ISO 日期串
 */
function toIso(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * @description 触发器展示用：斜杠更易读，存储仍用连字符。
 * @param value YYYY-MM-DD
 * @returns 将连字符换成斜杠后的展示文案
 */
function display(value: string) {
  return value.replaceAll('-', '/')
}

/**
 * @description 细描边月导航箭头，替代 DayPicker 默认粗图标。
 * @param props.orientation 朝向，缺省向左
 * @param props.className 库传入的额外类名，缺省当空串，避免拼出 "undefined"
 * @param props.disabled 禁用时降低透明度
 * @returns 24 视口内的描边箭头
 */
function ThinChevron({ orientation = 'left', className, disabled }: ChevronProps) {
  const path =
    orientation === 'right'
      ? 'M10 7l5 5-5 5'
      : orientation === 'up'
        ? 'M7 14l5-5 5 5'
        : orientation === 'down'
          ? 'M7 10l5 5 5-5'
          : 'M14 7l-5 5 5 5'
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`h-4 w-4 text-mute-soft ${disabled ? 'opacity-40' : ''} ${className ?? '' /* 库未传 class 时不写入 undefined */}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d={path} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * @description 日期区间选择：先点起点再点终点，确认后才写回；点外部或 Escape 取消草稿，避免误触改筛选。
 * @param props.from 已确认起点 YYYY-MM-DD；空串表示未选
 * @param props.to 已确认终点 YYYY-MM-DD
 * @param props.onChange 确认或清除后回写起止
 * @returns 区间触发条；打开时为草稿日历与清除/取消/确认
 */
export default function DateRangeField({ from, to, onChange }: DateRangeFieldProps) {
  const [open, setOpen] = useState(false)
  // 面板内草稿与已确认值分离，取消时可丢弃。
  const [tempFrom, setTempFrom] = useState(from)
  const [tempTo, setTempTo] = useState(to)
  /** true 表示已选起点、等待终点点击。 */
  const [awaitingEnd, setAwaitingEnd] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const confirmedFrom = parseIso(from)
  const confirmedTo = parseIso(to)
  const draftFrom = parseIso(tempFrom)
  const draftTo = parseIso(tempTo)
  // DayPicker range 需要 to；仅有起点时用自身占位，才能高亮单日。
  const selected: DateRange | undefined = draftFrom
    ? { from: draftFrom, to: draftTo ?? draftFrom }
    : undefined
  const hasRange = Boolean(confirmedFrom && confirmedTo)

  function openPanel() {
    setTempFrom(from)
    setTempTo(to)
    setAwaitingEnd(false)
    setOpen(true)
  }

  function cancel() {
    setTempFrom(from)
    setTempTo(to)
    setAwaitingEnd(false)
    setOpen(false)
  }

  function confirm() {
    // 只选了一天：起止相同，当作单日区间。
    if (tempFrom && !tempTo) {
      onChange(tempFrom, tempFrom)
    } else {
      onChange(tempFrom, tempTo)
    }
    setAwaitingEnd(false)
    setOpen(false)
  }

  function clear() {
    setTempFrom('')
    setTempTo('')
    setAwaitingEnd(false)
    onChange('', '')
  }

  // 点面板外或 Escape 丢弃草稿。依赖 from/to：外部筛选被重置时，cancel 能回到最新已确认值。
  useEffect(() => {
    if (!open) return

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) cancel()
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      cancel()
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, from, to])

  /**
   * @description 自定义两点选区：第一次设起点并清空终点；第二次按日历序排布起止，允许终点早于起点（自动对调）。
   * @param _range DayPicker 的 range 草稿，此处不用，改由 awaitingEnd 自己记步骤
   * @param day 本次点中的日期
   * @returns 无。只更新草稿起止
   */
  function chooseDay(_range: DateRange | undefined, day: Date) {
    const iso = toIso(day)
    if (!awaitingEnd || !tempFrom) {
      setTempFrom(iso)
      setTempTo('')
      setAwaitingEnd(true)
      return
    }
    const start = tempFrom <= iso ? tempFrom : iso
    const end = tempFrom <= iso ? iso : tempFrom
    setTempFrom(start)
    setTempTo(end)
    setAwaitingEnd(false)
  }

  const label = hasRange ? `${display(from)} - ${display(to)}` : '不限时间'

  return (
    <div ref={rootRef} className="relative block">
      <button
        type="button"
        className={`flex w-full min-w-0 items-center border-b bg-transparent py-2 pr-6 text-left text-sm font-light transition-colors duration-500 ease-in-out focus:outline-none ${
          open ? 'border-ink' : 'border-hairline/40 focus:border-b-ink-soft'
        } ${hasRange ? 'text-ink' : 'text-mute-soft'}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? cancel() : openPanel())}
      >
        <span className="truncate">{label}</span>
      </button>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-mute-soft"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <rect x="4" y="5" width="16" height="14" rx="1.5" />
        <path d="M8 3.5v3M16 3.5v3M4 10h16" strokeLinecap="round" />
      </svg>
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="选择日期范围"
          className="absolute top-full left-0 z-50 mt-1 max-h-[70vh] w-full min-w-[min(100%,20rem)] overflow-y-auto rounded-xl border border-hairline/50 bg-white px-3 py-4 shadow-paper scrollbar-hide"
        >
          <DayPicker
            mode="range"
            locale={zhCN}
            // 1 = 周一开始，与中文周序一致；关掉切月动画，避免面板高度跟着跳
            weekStartsOn={1}
            navLayout="around"
            animate={false}
            selected={selected}
            // 草稿起点优先，否则已确认起点，都没有则本月，避免打开空白月
            defaultMonth={draftFrom ?? confirmedFrom ?? new Date()}
            onSelect={chooseDay}
            style={calendarStyle}
            className="w-full text-ink"
            classNames={{
              root: 'rdp-root w-full',
              months: 'rdp-months !w-full !max-w-none',
              month:
                'rdp-month !grid !w-full !grid-cols-[auto_1fr_auto] !items-center',
              month_grid: 'rdp-month_grid col-span-3 row-start-2 w-full table-fixed',
              month_caption:
                'rdp-month_caption col-start-2 row-start-1 !mx-0 !w-auto !justify-center !text-xs !font-light text-mute-warm',
              caption_label: 'rdp-caption_label !text-xs !font-light text-mute-warm',
              weekdays: 'rdp-weekdays',
              weekday: 'rdp-weekday !w-full text-center !text-xs !font-light text-mute-warm',
              week: 'rdp-week',
              day: 'rdp-day !w-full text-center',
              selected: 'rdp-selected !text-sm !font-light',
              day_button: 'rdp-day_button mx-auto font-light text-ink',
              button_previous:
                'rdp-button_previous !static col-start-1 row-start-1 text-mute-soft',
              button_next: 'rdp-button_next !static col-start-3 row-start-1 text-mute-soft',
            }}
            components={{ Chevron: ThinChevron }}
          />
          <div className="mt-4 flex items-center justify-between border-t border-hairline/40 pt-3">
            <button
              type="button"
              className="min-h-11 text-sm font-light text-mute-soft"
              onClick={clear}
            >
              清除
            </button>
            <div className="flex items-center gap-4">
              <button
                type="button"
                className="min-h-11 text-sm font-light text-mute-warm"
                onClick={cancel}
              >
                取消
              </button>
              <button
                type="button"
                className="min-h-11 text-sm font-light text-ink"
                onClick={confirm}
              >
                确认
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
