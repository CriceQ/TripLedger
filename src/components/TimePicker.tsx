import { WheelPicker, WheelPickerWrapper } from '@ncdai/react-wheel-picker'
import '@ncdai/react-wheel-picker/style.css'
import { useId, useState } from 'react'
import CenterModal from './CenterModal'
import {
  WHEEL_ITEM_HEIGHT,
  WHEEL_VISIBLE_COUNT,
  wheelClassNames,
} from './wheelStyles'

type TimePickerProps = {
  value: string
  onChange: (value: string) => void
  align?: 'start' | 'end'
}

const HOURS = Array.from({ length: 24 }, (_, hour) => {
  const label = String(hour).padStart(2, '0')
  return { value: label, label }
})

const MINUTES = Array.from({ length: 60 }, (_, minute) => {
  const label = String(minute).padStart(2, '0')
  return { value: label, label }
})

function parseTime(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) return null
  return { hour: match[1], minute: match[2] }
}

export default function TimePicker({ value, onChange }: TimePickerProps) {
  const parsed = parseTime(value)
  const [open, setOpen] = useState(false)
  const [hour, setHour] = useState(parsed?.hour ?? '00')
  const [minute, setMinute] = useState(parsed?.minute ?? '00')
  const panelId = useId()

  function openPanel() {
    const next = parseTime(value)
    setHour(next?.hour ?? '00')
    setMinute(next?.minute ?? '00')
    setOpen(true)
  }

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
        onClick={() => (open ? setOpen(false) : openPanel())}
      >
        <span className="truncate">{parsed ? value : '选择时间'}</span>
      </button>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <circle cx="12" cy="12" r="7" />
        <path d="M12 8.5V12l2.5 1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <CenterModal
        open={open}
        title="选择时间"
        size="lg"
        maskBlur={false}
        onClose={() => setOpen(false)}
        cancelLabel="清除"
        onCancel={() => {
          onChange('')
          setOpen(false)
        }}
        onConfirm={() => {
          onChange(`${hour}:${minute}`)
          setOpen(false)
        }}
      >
        <div id={panelId} className="bg-white px-1 pt-1 pb-2">
          <div className="grid grid-cols-2 px-4 pb-1">
            <p className="text-center text-xs font-light text-[#9ca3af]">小时</p>
            <p className="text-center text-xs font-light text-[#9ca3af]">分钟</p>
          </div>
          <WheelPickerWrapper className="bg-white">
            <WheelPicker
              value={hour}
              options={HOURS}
              infinite
              visibleCount={WHEEL_VISIBLE_COUNT}
              optionItemHeight={WHEEL_ITEM_HEIGHT}
              onValueChange={setHour}
              classNames={wheelClassNames}
            />
            <WheelPicker
              value={minute}
              options={MINUTES}
              infinite
              visibleCount={WHEEL_VISIBLE_COUNT}
              optionItemHeight={WHEEL_ITEM_HEIGHT}
              onValueChange={setMinute}
              classNames={wheelClassNames}
            />
          </WheelPickerWrapper>
        </div>
      </CenterModal>
    </div>
  )
}
