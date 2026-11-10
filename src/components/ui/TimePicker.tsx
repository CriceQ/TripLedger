/**
 * @file 时分滚轮选择
 * @description
 * 触发条只展示已存的 HH:mm。打开时把滚轮草稿同步成该值，解析失败则从 00:00 起。
 * 确定才写回，清除写成空串。时、分滚轮无限循环，从 23 点可以拨到 0 点。
 */
import { WheelPicker, WheelPickerWrapper } from '@ncdai/react-wheel-picker'
import '@ncdai/react-wheel-picker/style.css'
import { useId, useState } from 'react'
import CenterModal from '@/components/ui/CenterModal'
import {
  WHEEL_ITEM_HEIGHT,
  WHEEL_VISIBLE_COUNT,
  wheelClassNames,
} from './wheelStyles'

type TimePickerProps = {
  value: string
  onChange: (value: string) => void
  /** 历史预留。当前弹层由 CenterModal 居中，组件不读取此字段。 */
  align?: 'start' | 'end'
  /** line=下划线触发条；block=卡片内嵌、左图标无底线 */
  variant?: 'line' | 'block'
}

// 24 小时、60 分钟各一项，标签即补零后的值，滚轮不用再格式化
const HOURS = Array.from({ length: 24 }, (_, hour) => {
  const label = String(hour).padStart(2, '0')
  return { value: label, label }
})

const MINUTES = Array.from({ length: 60 }, (_, minute) => {
  const label = String(minute).padStart(2, '0')
  return { value: label, label }
})

/**
 * @description 只接受 HH:mm，且时不超过 23、分不超过 59。否则返回 null，触发条显示占位而不是脏字符串。
 * @param value 表单里的时间字符串
 * @returns 补零后的时与分；格式或范围不对时 null
 */
function parseTime(value: string) {
  // 兼容导入时的中文冒号「12：55」、一位时分「9:5」
  const normalized = value.trim().replace(/\uFF1A/g, ':').replace(/\s+/g, '')
  const match = /^(\d{1,2}):(\d{1,2})$/.exec(normalized)
  // 空串或「选择时间」都不是时间
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  // 正则只保证数字，24:00、12:99 仍要拒掉
  if (hour > 23 || minute > 59) return null
  return {
    hour: String(hour).padStart(2, '0'),
    minute: String(minute).padStart(2, '0'),
  }
}

/**
 * @description 时分选择器。草稿与已存值分开，取消（关闭）不写回。
 * @param props.value 已存 HH:mm，空串或非法视为未选
 * @param props.onChange 确定写回 HH:mm，清除写回空串
 * @returns 下划线触发条，以及居中的时分滚轮弹层
 */
export default function TimePicker({
  value,
  onChange,
  variant = 'line',
}: TimePickerProps) {
  const parsed = parseTime(value)
  const [open, setOpen] = useState(false)
  // 非法时间不沿用脏值，滚轮从 00:00 起
  const [hour, setHour] = useState(parsed?.hour ?? '00')
  const [minute, setMinute] = useState(parsed?.minute ?? '00')
  const panelId = useId()
  const isBlock = variant === 'block'

  function openPanel() {
    const next = parseTime(value)
    // 每次打开都按最新 value 重同步，避免上次取消的草稿残留
    setHour(next?.hour ?? '00')
    setMinute(next?.minute ?? '00')
    setOpen(true)
  }

  return (
    <div className="relative block w-full min-w-0">
      <button
        type="button"
        className={
          isBlock
            ? `flex min-h-11 w-full min-w-0 items-center gap-1.5 bg-transparent px-3 py-2.5 text-left text-sm font-light focus:outline-none active:opacity-70 ${
                parsed ? 'text-ink-body' : 'text-mute-warm-soft'
              }`
            : `flex h-8 w-full min-w-0 items-center border-b bg-transparent px-0 py-1 pr-6 text-left text-sm font-light transition-colors duration-500 ease-in-out focus:outline-none ${
                open ? 'border-ink-soft' : 'border-hairline/40 focus:border-b-ink-soft'
              } ${parsed ? 'text-ink-body' : 'text-mute-warm-soft'}`
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? setOpen(false) : openPanel())}
      >
        {isBlock ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 shrink-0 text-mute"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <circle cx="12" cy="12" r="7" />
            <path d="M12 8.5V12l2.5 1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : null}
        <span className="min-w-0 truncate">{parsed ? value : '选择时间'}</span>
      </button>
      {isBlock ? null : (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-mute-soft"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <circle cx="12" cy="12" r="7" />
          <path d="M12 8.5V12l2.5 1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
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
            <p className="text-center text-xs font-light text-mute-soft">小时</p>
            <p className="text-center text-xs font-light text-mute-soft">分钟</p>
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
