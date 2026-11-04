/**
 * @file 表单用滚轮选择（触发条 + CenterModal + WheelPicker）
 * @description
 * 打开时把 draft 同步为当前合法 value（非法则回落第一项），
 * 确认才 onChange，取消不污染表单。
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

export type WheelSelectOption = {
  value: string
  label: string
}

type WheelSelectProps = {
  value: string
  onChange: (value: string) => void
  options: readonly WheelSelectOption[]
  placeholder?: string
  title?: string
  /** 是否首尾相接循环滚动 */
  infinite?: boolean
}

/**
 * @description 下划线风格触发器 + 居中滚轮弹层
 * @param props.value 受控当前值
 * @param props.onChange 确认后回调
 * @param props.options 选项列表
 * @param props.title 弹层标题 / aria-label
 * @param props.infinite 滚轮是否无限循环
 */
export default function WheelSelect({
  value,
  onChange,
  options,
  placeholder = '请选择',
  title = '请选择',
  infinite = false,
}: WheelSelectProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const panelId = useId()
  const selected = options.find((option) => option.value === value)

  function openPanel() {
    const fallback = options[0]?.value ?? ''
    // value 不在 options 时（历史脏数据）回落首项，避免滚轮空白
    const next = options.some((option) => option.value === value) ? value : fallback
    setDraft(next)
    setOpen(true)
  }

  return (
    <div className="relative block">
      <button
        type="button"
        className={`flex h-10 w-full min-w-0 items-center border-b bg-transparent px-0 py-1.5 pr-6 text-left text-base font-light transition-colors duration-500 ease-in-out focus:outline-none ${
          open ? 'border-[#4a5568]' : 'border-[#d4d4cf] focus:border-b-gray-400'
        } ${selected ? 'text-[#4a5568]' : 'text-[#9ca3af]'}`}
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? setOpen(false) : openPanel())}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
      </button>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <CenterModal
        open={open}
        title={title}
        size="lg"
        maskBlur={false}
        onClose={() => setOpen(false)}
        onConfirm={() => {
          if (draft) onChange(draft)
          setOpen(false)
        }}
      >
        <div id={panelId} className="bg-white px-1 pt-1 pb-2">
          <WheelPickerWrapper className="bg-white">
            <WheelPicker
              value={draft}
              options={[...options]}
              infinite={infinite}
              visibleCount={WHEEL_VISIBLE_COUNT}
              optionItemHeight={WHEEL_ITEM_HEIGHT}
              onValueChange={setDraft}
              classNames={wheelClassNames}
            />
          </WheelPickerWrapper>
        </div>
      </CenterModal>
    </div>
  )
}
