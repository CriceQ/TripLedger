/**
 * @file 日常账本 · 导出范围选择
 * @description
 * 点击「导出账单」后弹出：快捷胶囊 + 自定义起止。
 * 自定义硬拦超过 730 天；确认后把区间交给页面独立拉数导出。
 */
import { useEffect, useState } from 'react'
import IsoDayWheelModal from '@/components/business/daily/IsoDayWheelModal'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'
import {
  exceedsMaxDaySpan,
  formatDateRangeLabel,
  normalizeDateRange,
  rangeForYear,
  rangeLastMonths,
  rangeThisMonth,
  type DateRange,
} from '@/utils/dailyLedger'

type Props = {
  open: boolean
  busy?: boolean
  onClose: () => void
  /** 用户确认区间后触发；快捷项点选即调用 */
  onConfirm: (range: DateRange) => void
}

type PresetId = 'month' | 'm3' | 'm6' | 'year' | 'custom'

const PRESETS: { id: PresetId; label: string }[] = [
  { id: 'month', label: '本月' },
  { id: 'm3', label: '近 3 个月' },
  { id: 'm6', label: '近 6 个月' },
  { id: 'year', label: '本年' },
  { id: 'custom', label: '自定义范围' },
]

type DayEdit = 'start' | 'end' | null

function presetRange(id: Exclude<PresetId, 'custom'>): DateRange {
  const now = new Date()
  if (id === 'month') return rangeThisMonth(now)
  if (id === 'm3') return rangeLastMonths(3, now)
  if (id === 'm6') return rangeLastMonths(6, now)
  return rangeForYear(now.getFullYear())
}

/** @description 导出时间范围：快捷胶囊 + 自定义两年硬限 */
export default function DailyExportRangeSheet({
  open,
  busy = false,
  onClose,
  onConfirm,
}: Props) {
  const [mode, setMode] = useState<'presets' | 'custom'>('presets')
  const [dayStart, setDayStart] = useState('')
  const [dayEnd, setDayEnd] = useState('')
  const [dayEdit, setDayEdit] = useState<DayEdit>(null)

  useEffect(() => {
    if (!open) return
    const seed = rangeThisMonth()
    setMode('presets')
    setDayStart(seed.start)
    setDayEnd(seed.end)
    setDayEdit(null)
  }, [open])

  function pickPreset(id: PresetId) {
    if (busy) return
    if (id === 'custom') {
      setMode('custom')
      return
    }
    onConfirm(presetRange(id))
  }

  function applyCustom() {
    if (busy) return
    if (!dayStart || !dayEnd) {
      showToast('请选择起止日期')
      return
    }
    const next = normalizeDateRange(dayStart, dayEnd)
    if (exceedsMaxDaySpan(next)) {
      showToast('最多只能导出两年内的数据')
      return
    }
    onConfirm(next)
  }

  const customOverLimit =
    Boolean(dayStart && dayEnd) &&
    exceedsMaxDaySpan(normalizeDateRange(dayStart, dayEnd))

  return (
    <>
      <CenterModal
        open={open}
        title="选择导出时间范围"
        onClose={busy ? () => undefined : onClose}
        showFooter={false}
        dismissible={!busy}
      >
        <div className="space-y-4 px-5 pb-5 pt-1">
          {mode === 'presets' ? (
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={busy}
                  className="rounded-full border border-line bg-paper px-3.5 py-2 text-xs font-light text-ink-soft transition-opacity active:opacity-70 disabled:opacity-50"
                  onClick={() => pickPreset(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  className="min-h-10 min-w-0 flex-1 rounded-full bg-line-soft px-3 text-center text-xs font-light tabular-nums text-ink-deep transition-opacity active:opacity-80 disabled:opacity-50"
                  onClick={() => setDayEdit('start')}
                >
                  起始：{dayStart || '选择'}
                </button>
                <span className="shrink-0 text-[11px] font-light text-mute">
                  至
                </span>
                <button
                  type="button"
                  disabled={busy}
                  className="min-h-10 min-w-0 flex-1 rounded-full bg-line-soft px-3 text-center text-xs font-light tabular-nums text-ink-deep transition-opacity active:opacity-80 disabled:opacity-50"
                  onClick={() => setDayEdit('end')}
                >
                  结束：{dayEnd || '选择'}
                </button>
              </div>
              <p
                className={`text-center text-[11px] font-light ${
                  customOverLimit ? 'text-red-500' : 'text-mute'
                }`}
              >
                {customOverLimit
                  ? '跨度超过两年，请缩短区间'
                  : `当前 ${formatDateRangeLabel({ start: dayStart, end: dayEnd })} · 最长两年`}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  className="min-h-11 flex-1 rounded-xl border border-line text-sm font-light text-ink-soft transition-opacity active:opacity-70 disabled:opacity-50"
                  onClick={() => setMode('presets')}
                >
                  返回
                </button>
                <button
                  type="button"
                  disabled={busy || customOverLimit}
                  className="min-h-11 flex-1 rounded-xl bg-ink text-sm font-light text-white transition-opacity active:opacity-80 disabled:opacity-40"
                  onClick={applyCustom}
                >
                  {busy ? '导出中…' : '确定导出'}
                </button>
              </div>
            </div>
          )}
        </div>
      </CenterModal>

      <IsoDayWheelModal
        open={dayEdit === 'start'}
        title="选择起始日"
        value={dayStart}
        onClose={() => setDayEdit(null)}
        onConfirm={(iso) => {
          setDayStart(iso)
          if (dayEnd && iso > dayEnd) setDayEnd(iso)
        }}
      />
      <IsoDayWheelModal
        open={dayEdit === 'end'}
        title="选择结束日"
        value={dayEnd}
        minIso={dayStart}
        onClose={() => setDayEdit(null)}
        onConfirm={(iso) => {
          setDayEnd(iso < dayStart ? dayStart : iso)
        }}
      />
    </>
  )
}
