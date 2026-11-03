import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { DayPicker } from 'react-day-picker'
import type { ChevronProps, DateRange } from 'react-day-picker'
import { zhCN } from 'react-day-picker/locale'
import 'react-day-picker/style.css'

type DateRangeFieldProps = {
  from: string
  to: string
  onChange: (from: string, to: string) => void
}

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

function toIso(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function display(value: string) {
  return value.replaceAll('-', '/')
}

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
      className={`h-4 w-4 text-[#9ca3af] ${disabled ? 'opacity-40' : ''} ${className ?? ''}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d={path} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function DateRangeField({ from, to, onChange }: DateRangeFieldProps) {
  const [open, setOpen] = useState(false)
  const [tempFrom, setTempFrom] = useState(from)
  const [tempTo, setTempTo] = useState(to)
  const [awaitingEnd, setAwaitingEnd] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const confirmedFrom = parseIso(from)
  const confirmedTo = parseIso(to)
  const draftFrom = parseIso(tempFrom)
  const draftTo = parseIso(tempTo)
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
          open ? 'border-[#4a5568]' : 'border-[#d4d4cf] focus:border-b-gray-400'
        } ${hasRange ? 'text-[#4a5568]' : 'text-[#9ca3af]'}`}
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
        className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]"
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
          className="absolute top-full left-0 z-50 mt-1 max-h-[70vh] w-full min-w-[min(100%,20rem)] overflow-y-auto rounded-xl border border-[#d4d4cf]/50 bg-white px-3 py-4 shadow-md scrollbar-hide"
        >
          <DayPicker
            mode="range"
            locale={zhCN}
            weekStartsOn={1}
            navLayout="around"
            animate={false}
            selected={selected}
            defaultMonth={draftFrom ?? confirmedFrom ?? new Date()}
            onSelect={chooseDay}
            style={calendarStyle}
            className="w-full text-[#4a5568]"
            classNames={{
              root: 'rdp-root w-full',
              months: 'rdp-months !w-full !max-w-none',
              month:
                'rdp-month !grid !w-full !grid-cols-[auto_1fr_auto] !items-center',
              month_grid: 'rdp-month_grid col-span-3 row-start-2 w-full table-fixed',
              month_caption:
                'rdp-month_caption col-start-2 row-start-1 !mx-0 !w-auto !justify-center !text-xs !font-light text-[#787774]',
              caption_label: 'rdp-caption_label !text-xs !font-light text-[#787774]',
              weekdays: 'rdp-weekdays',
              weekday: 'rdp-weekday !w-full text-center !text-xs !font-light text-[#787774]',
              week: 'rdp-week',
              day: 'rdp-day !w-full text-center',
              selected: 'rdp-selected !text-sm !font-light',
              day_button: 'rdp-day_button mx-auto font-light text-[#4a5568]',
              button_previous:
                'rdp-button_previous !static col-start-1 row-start-1 text-[#9ca3af]',
              button_next: 'rdp-button_next !static col-start-3 row-start-1 text-[#9ca3af]',
            }}
            components={{ Chevron: ThinChevron }}
          />
          <div className="mt-4 flex items-center justify-between border-t border-[#d4d4cf]/60 pt-3">
            <button
              type="button"
              className="min-h-11 text-sm font-light text-[#9ca3af]"
              onClick={clear}
            >
              清除
            </button>
            <div className="flex items-center gap-4">
              <button
                type="button"
                className="min-h-11 text-sm font-light text-[#787774]"
                onClick={cancel}
              >
                取消
              </button>
              <button
                type="button"
                className="min-h-11 text-sm font-light text-[#4a5568]"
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
