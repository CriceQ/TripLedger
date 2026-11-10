/**
 * @file 年月日三列滚轮弹层
 * @description 自定义筛选「起始 / 结束」点选后弹出；确认才回写。
 */
import { useEffect, useMemo, useState } from 'react'
import { WheelPicker, WheelPickerWrapper } from '@ncdai/react-wheel-picker'
import CenterModal from '@/components/ui/CenterModal'
import {
  WHEEL_ITEM_HEIGHT,
  wheelClassNames,
} from '@/components/ui/wheelStyles'
import {
  buildDateRangeYearOptions,
  composeIsoDay,
  daysInMonth,
  parseIsoDay,
} from '@/utils/dailyLedger'

type Props = {
  open: boolean
  title: string
  value: string
  /** 结束日选择时的下限（含）；起始日不传 */
  minIso?: string
  onClose: () => void
  onConfirm: (iso: string) => void
}

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const month = index + 1
  return { value: String(month), label: `${month}月` }
})

/** 三列滚轮可见行（4 的倍数，紧凑） */
const VISIBLE = 8

/** @description 年月日滚轮：确认写回 ISO 日 */
export default function IsoDayWheelModal({
  open,
  title,
  value,
  minIso,
  onClose,
  onConfirm,
}: Props) {
  const now = new Date()
  const parsed = parseIsoDay(value) ?? parseIsoDay(minIso ?? '')
  const [year, setYear] = useState(
    String(parsed?.year ?? now.getFullYear()),
  )
  const [month, setMonth] = useState(
    String(parsed?.month ?? now.getMonth() + 1),
  )
  const [day, setDay] = useState(String(parsed?.day ?? now.getDate()))

  const yearOptions = useMemo(
    () => buildDateRangeYearOptions(new Date(), undefined, Number(year)),
    [year],
  )

  const dayOptions = useMemo(() => {
    const y = Number(year)
    const m = Number(month)
    const count = Number.isFinite(y) && Number.isFinite(m) ? daysInMonth(y, m) : 31
    return Array.from({ length: count }, (_, index) => {
      const d = index + 1
      return { value: String(d), label: `${d}日` }
    })
  }, [year, month])

  // 打开时同步草稿：有合法 value 用 value；否则默认今天
  useEffect(() => {
    if (!open) return
    const next = parseIsoDay(value) ?? parseIsoDay(minIso ?? '')
    const today = new Date()
    const seed = next ?? {
      year: today.getFullYear(),
      month: today.getMonth() + 1,
      day: today.getDate(),
    }
    setYear(String(seed.year))
    setMonth(String(seed.month))
    setDay(String(seed.day))
  }, [open, value, minIso])

  useEffect(() => {
    const max = dayOptions.length
    if (Number(day) > max) setDay(String(max))
  }, [dayOptions, day])

  function handleConfirm() {
    let iso = composeIsoDay(Number(year), Number(month), Number(day))
    // 结束日不得早于起始日
    if (minIso && iso < minIso) iso = minIso
    onConfirm(iso)
    onClose()
  }

  return (
    <CenterModal
      open={open}
      title={title}
      size="lg"
      maskBlur={false}
      overflowVisible
      onClose={onClose}
      onConfirm={handleConfirm}
      confirmLabel="确定"
    >
      <div className="bg-white px-1 pt-1 pb-2">
        <div className="grid grid-cols-3 px-1 pb-1">
          <p className="text-center text-xs font-light text-mute-soft">年</p>
          <p className="text-center text-xs font-light text-mute-soft">月</p>
          <p className="text-center text-xs font-light text-mute-soft">日</p>
        </div>
        <WheelPickerWrapper className="bg-white">
          <WheelPicker
            value={year}
            options={yearOptions}
            visibleCount={VISIBLE}
            optionItemHeight={WHEEL_ITEM_HEIGHT}
            onValueChange={setYear}
            classNames={wheelClassNames}
          />
          <WheelPicker
            value={month}
            options={MONTH_OPTIONS}
            visibleCount={VISIBLE}
            optionItemHeight={WHEEL_ITEM_HEIGHT}
            onValueChange={setMonth}
            classNames={wheelClassNames}
          />
          <WheelPicker
            value={day}
            options={dayOptions}
            infinite
            visibleCount={VISIBLE}
            optionItemHeight={WHEEL_ITEM_HEIGHT}
            onValueChange={setDay}
            classNames={wheelClassNames}
          />
        </WheelPickerWrapper>
      </div>
    </CenterModal>
  )
}
