/**
 * @file 日期选择 · 年月滚轮面板
 * @description 从 DatePicker 弹层内迁出的年份/月份 WheelPicker + 取消确定。
 */
import { WheelPicker, WheelPickerWrapper } from '@ncdai/react-wheel-picker'
import '@ncdai/react-wheel-picker/style.css'
import { MONTH_OPTIONS } from '@/components/ui/datePickerModel'
import {
  WHEEL_ITEM_HEIGHT,
  WHEEL_VISIBLE_COUNT,
  wheelClassNames,
} from './wheelStyles'

type Props = {
  draftYear: string
  draftMonth: string
  yearOptions: { value: string; label: string }[]
  onYearChange: (next: string) => void
  onMonthChange: (next: string) => void
  onCancel: () => void
  onConfirm: () => void
}

/** @description 年月双列滚轮 */
export default function DatePickerMonthWheel({
  draftYear,
  draftMonth,
  yearOptions,
  onYearChange,
  onMonthChange,
  onCancel,
  onConfirm,
}: Props) {
  return (
    <div className="pt-1">
      <div className="grid grid-cols-2 px-2 pb-1">
        <p className="text-center text-xs font-light text-mute-soft">年份</p>
        <p className="text-center text-xs font-light text-mute-soft">月份</p>
      </div>
      <WheelPickerWrapper className="bg-transparent">
        <WheelPicker
          value={draftYear}
          options={yearOptions}
          visibleCount={WHEEL_VISIBLE_COUNT}
          optionItemHeight={WHEEL_ITEM_HEIGHT}
          onValueChange={onYearChange}
          classNames={wheelClassNames}
        />
        <WheelPicker
          value={draftMonth}
          options={MONTH_OPTIONS}
          visibleCount={WHEEL_VISIBLE_COUNT}
          optionItemHeight={WHEEL_ITEM_HEIGHT}
          onValueChange={onMonthChange}
          classNames={wheelClassNames}
        />
      </WheelPickerWrapper>
      <div className="mt-1 flex gap-4 border-t border-hairline/40">
        <button
          type="button"
          className="min-h-11 flex-1 text-base font-light text-ink-soft"
          onClick={onCancel}
        >
          取消
        </button>
        <button
          type="button"
          className="min-h-11 flex-1 text-base font-medium text-ink"
          onClick={onConfirm}
        >
          确定
        </button>
      </div>
    </div>
  )
}
