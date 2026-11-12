// size-exempt: 日常统计区间预设与自定义日历选择同一面板，强相关不宜再拆
/**
 * @file 日常账本 · 全局时间筛选底部面板
 * @description
 * 三档全滚轮：单月 / 整年 / 自定义（起止胶囊 + 年月日滚轮）。
 * 高度随内容自适应并平滑过渡；两年跨度仅约束自定义「应用」。
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { WheelPicker, WheelPickerWrapper } from '@ncdai/react-wheel-picker'
import IsoDayWheelModal from '@/components/business/daily/IsoDayWheelModal'
import SegmentedControl from '@/components/ui/SegmentedControl'
import { showToast } from '@/components/ui/Toast'
import {
  WHEEL_ITEM_HEIGHT,
  wheelClassNames,
} from '@/components/ui/wheelStyles'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { OVERLAY_EXIT_MS, useOverlayPresence } from '@/hooks/useOverlayPresence'
import {
  buildDateRangeYearOptions,
  exceedsMaxDaySpan,
  formatDateRangeLabel,
  isFullCalendarYear,
  isSingleCalendarMonth,
  normalizeDateRange,
  parseIsoDay,
  rangeForYear,
  rangeForYearMonth,
  toLocalIsoDay,
  type DateRange,
} from '@/utils/dailyLedger'

type Props = {
  open: boolean
  value: DateRange
  onClose: () => void
  onChange: (next: DateRange) => void
}

type FilterMode = 'month' | 'year' | 'custom'
type DayEditTarget = 'start' | 'end' | null

const MODE_OPTIONS = [
  { value: 'month' as const, label: '单月' },
  { value: 'year' as const, label: '整年' },
  { value: 'custom' as const, label: '自定义' },
]

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const month = index + 1
  return { value: String(month), label: `${month}月` }
})

/** 紧凑滚轮可见行（4 的倍数） */
const SHEET_WHEEL_VISIBLE = 8

/** @description 由当前区间推断应打开的 Tab */
function resolveMode(range: DateRange): FilterMode {
  if (isFullCalendarYear(range)) return 'year'
  if (isSingleCalendarMonth(range)) return 'month'
  return 'custom'
}

/**
 * @description 单月滚轮草稿年月。
 * 已应用单月 → 用该月；整年 → 年份取区间年、月份用「今天」（因 start 恒为 1/1）；
 * 自定义 → 用起点年月；非法则回落真实当前年月。
 */
function resolveMonthDraft(range: DateRange): { year: string; month: string } {
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1

  if (isSingleCalendarMonth(range)) {
    const parsed = parseIsoDay(range.start)
    return {
      year: String(parsed?.year ?? currentYear),
      month: String(parsed?.month ?? currentMonth),
    }
  }

  if (isFullCalendarYear(range)) {
    const parsed = parseIsoDay(range.start)
    return {
      year: String(parsed?.year ?? currentYear),
      // 整年 start 永远是 1 月 1 日，绝不能当月份草稿
      month: String(currentMonth),
    }
  }

  const parsed = parseIsoDay(range.start)
  return {
    year: String(parsed?.year ?? currentYear),
    month: String(parsed?.month ?? currentMonth),
  }
}

/** @description 底部滑出：单月 / 整年 / 自定义（全滚轮） */
export default function DailyDateRangeSheet({
  open,
  value,
  onClose,
  onChange,
}: Props) {
  const { mounted, shown } = useOverlayPresence(open)
  const contentRef = useRef<HTMLDivElement>(null)
  const [contentHeight, setContentHeight] = useState(0)

  const [mode, setMode] = useState<FilterMode>('year')
  const initialDraft = resolveMonthDraft(value)
  const [draftYear, setDraftYear] = useState(initialDraft.year)
  const [draftMonth, setDraftMonth] = useState(initialDraft.month)
  const [dayStart, setDayStart] = useState(value.start)
  const [dayEnd, setDayEnd] = useState(value.end)
  const [dayEdit, setDayEdit] = useState<DayEditTarget>(null)

  const yearOptions = useMemo(
    () => buildDateRangeYearOptions(new Date(), undefined, Number(draftYear)),
    [draftYear],
  )

  // 打开时同步草稿；Tab 按当前区间推断（整年不把 1 月当单月默认）
  useEffect(() => {
    if (!open) return
    const draft = resolveMonthDraft(value)
    setDraftYear(draft.year)
    setDraftMonth(draft.month)
    if (isFullCalendarYear(value)) {
      // 自定义若从整年切入，起止默认今天，避免停在 1/1～12/31
      const today = toLocalIsoDay(new Date())
      setDayStart(today)
      setDayEnd(today)
    } else {
      setDayStart(value.start)
      setDayEnd(value.end)
    }
    setDayEdit(null)
    setMode(resolveMode(value))
  }, [open, value.start, value.end])

  /** 切到单月时再校准一次，防止整年 start=1/1 残留 */
  function handleModeChange(next: FilterMode) {
    setMode(next)
    if (next === 'month') {
      const draft = resolveMonthDraft(value)
      setDraftYear(draft.year)
      setDraftMonth(draft.month)
    }
    if (next === 'custom' && isFullCalendarYear(value)) {
      const today = toLocalIsoDay(new Date())
      setDayStart(today)
      setDayEnd(today)
    }
  }

  useEffect(() => {
    if (!open) return
    return registerModalDismiss(onClose)
  }, [open, onClose])

  // 内容高度自适应 + 平滑过渡
  useLayoutEffect(() => {
    const node = contentRef.current
    if (!node) return

    function measure() {
      if (!contentRef.current) return
      setContentHeight(contentRef.current.scrollHeight)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [mode, dayStart, dayEnd, draftYear, draftMonth, open])

  function applyRange() {
    if (mode === 'month') {
      const year = Number(draftYear)
      const month = Number(draftMonth)
      if (!Number.isFinite(year) || !Number.isFinite(month)) {
        showToast('请选择有效的年月')
        return
      }
      onChange(rangeForYearMonth(year, month))
      onClose()
      return
    }

    if (mode === 'year') {
      const year = Number(draftYear)
      if (!Number.isFinite(year)) {
        showToast('请选择有效的年份')
        return
      }
      onChange(rangeForYear(year))
      onClose()
      return
    }

    if (!dayStart || !dayEnd) {
      showToast('请选择起止日期')
      return
    }
    const next = normalizeDateRange(dayStart, dayEnd)
    if (exceedsMaxDaySpan(next)) {
      showToast('最多只能查询两年内的数据')
      return
    }
    onChange(next)
    onClose()
  }

  function handleStartConfirm(iso: string) {
    setDayStart(iso)
    // 起始晚于结束时，把结束抬到起始
    if (dayEnd && iso > dayEnd) setDayEnd(iso)
  }

  function handleEndConfirm(iso: string) {
    setDayEnd(iso < dayStart ? dayStart : iso)
  }

  if (!mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label="关闭"
        className={`absolute inset-0 bg-ink/30 transition-opacity duration-200 ease-out ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="选择时间范围"
        className={`relative z-10 w-full max-w-lg rounded-t-2xl bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_30px_rgba(15,23,42,0.08)] transition-[opacity,transform] duration-200 ease-out ${
          shown
            ? 'translate-y-0 opacity-100'
            : 'translate-y-full opacity-0'
        }`}
        style={{ transitionDuration: `${OVERLAY_EXIT_MS}ms` }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
        <p className="mb-1 text-center text-sm font-light text-mute-warm">
          筛选时间
        </p>
        <p className="mb-3 text-center text-[11px] font-light tabular-nums text-mute">
          当前 {formatDateRangeLabel(value)}
        </p>

        <SegmentedControl
          ariaLabel="筛选模式"
          options={MODE_OPTIONS}
          value={mode}
          onChange={handleModeChange}
        />

        <div
          className="mt-2 overflow-hidden transition-[height] duration-300 ease-out"
          style={{ height: contentHeight > 0 ? contentHeight : 'auto' }}
        >
          <div ref={contentRef}>
            {mode === 'month' ? (
              <div className="py-1">
                <div className="grid grid-cols-2 px-1">
                  <p className="text-center text-[11px] font-light text-mute-soft">
                    年
                  </p>
                  <p className="text-center text-[11px] font-light text-mute-soft">
                    月
                  </p>
                </div>
                {/* key：打开/切档后强制滚轮吸附到草稿年月，避免停在旧的 1 月 */}
                <WheelPickerWrapper
                  key={`month-wheels-${draftYear}-${draftMonth}`}
                  className="bg-transparent"
                >
                  <WheelPicker
                    value={draftYear}
                    options={yearOptions}
                    visibleCount={SHEET_WHEEL_VISIBLE}
                    optionItemHeight={WHEEL_ITEM_HEIGHT}
                    onValueChange={setDraftYear}
                    classNames={wheelClassNames}
                  />
                  <WheelPicker
                    value={draftMonth}
                    options={MONTH_OPTIONS}
                    visibleCount={SHEET_WHEEL_VISIBLE}
                    optionItemHeight={WHEEL_ITEM_HEIGHT}
                    onValueChange={setDraftMonth}
                    classNames={wheelClassNames}
                  />
                </WheelPickerWrapper>
              </div>
            ) : null}

            {mode === 'year' ? (
              <div className="py-1">
                <p className="text-center text-[11px] font-light text-mute-soft">
                  年
                </p>
                <div className="mx-auto w-1/2">
                  <WheelPickerWrapper className="bg-transparent">
                    <WheelPicker
                      value={draftYear}
                      options={yearOptions}
                      visibleCount={SHEET_WHEEL_VISIBLE}
                      optionItemHeight={WHEEL_ITEM_HEIGHT}
                      onValueChange={setDraftYear}
                      classNames={wheelClassNames}
                    />
                  </WheelPickerWrapper>
                </div>
              </div>
            ) : null}

            {mode === 'custom' ? (
              <div className="flex items-center gap-2 py-3">
                <button
                  type="button"
                  className="min-h-10 min-w-0 flex-1 rounded-full bg-line-soft px-3 text-center text-xs font-light tabular-nums text-ink-deep transition-opacity active:opacity-80"
                  onClick={() => setDayEdit('start')}
                >
                  起始：{dayStart || '选择'}
                </button>
                <span className="shrink-0 text-[11px] font-light text-mute">
                  至
                </span>
                <button
                  type="button"
                  className="min-h-10 min-w-0 flex-1 rounded-full bg-line-soft px-3 text-center text-xs font-light tabular-nums text-ink-deep transition-opacity active:opacity-80"
                  onClick={() => setDayEdit('end')}
                >
                  结束：{dayEnd || '选择'}
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          className="mt-2 min-h-11 w-full rounded-xl bg-ink text-sm font-light text-white transition-opacity active:opacity-80"
          onClick={applyRange}
        >
          应用
        </button>
      </div>

      <IsoDayWheelModal
        open={dayEdit === 'start'}
        title="选择起始日"
        value={dayStart}
        onClose={() => setDayEdit(null)}
        onConfirm={handleStartConfirm}
      />
      <IsoDayWheelModal
        open={dayEdit === 'end'}
        title="选择结束日"
        value={dayEnd}
        minIso={dayStart}
        onClose={() => setDayEdit(null)}
        onConfirm={handleEndConfirm}
      />
    </div>,
    document.body,
  )
}
