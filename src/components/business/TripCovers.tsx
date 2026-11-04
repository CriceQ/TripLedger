/**
 * @file 行程封面卡片（必应风景图 + 本地 SVG 兜底）
 * @description
 * 每张卡展示城市、周期和分币种合计；长按打开编辑或删除。
 * 封面先垫本地 SVG，必应图预加载成功后再淡入。URL 记在模块级 Set：
 * 离开再回到明细时卡片会重挂载，缓存图片常常跳过 onLoad，仍要直接显示照片。
 * 改名或删除失败只 toast，弹窗留着，busy 一定在 finally 里放开。
 */
import { useMemo, useState } from 'react'
import type { Expense } from '@/types'
import TripCard from '@/components/business/TripCard'
import TripCoverDeleteModal from '@/components/business/TripCoverDeleteModal'
import TripCoverEditModal from '@/components/business/TripCoverEditModal'
import TripCoverMenuSheet from '@/components/business/TripCoverMenuSheet'
import { showToast } from '@/components/ui/Toast'
import {
  currencyTotals,
  latestDate,
  parseTripParts,
  periodFromIso,
  splitTripName,
} from '@/utils/tripCover'

type TripSource = {
  name: string
  dates: string[]
}

type TripCoversProps = {
  trips: TripSource[]
  expenses: Expense[]
  onSelect: (tripName: string) => void
  onGoEntry?: () => void
  onRenameTrip: (oldName: string, newName: string) => Promise<void>
  onDeleteTrip: (name: string) => Promise<void>
}

/**
 * @description 行程封面列表。无行程时引导去记账；长按后可改名或连同账单删除。
 * @param props.trips 行程名及其日期
 * @param props.expenses 全部账单，内部再按行程名过滤
 * @param props.onSelect 进入该行程明细
 * @param props.onGoEntry 空列表时的「去记账」，不传则不显示按钮
 * @param props.onRenameTrip 确认改名；拒绝时 toast 并保留弹窗
 * @param props.onDeleteTrip 确认删除；拒绝时 toast 并保留弹窗
 * @returns 封面网格，以及编辑、删除确认弹层
 */
export default function TripCovers({
  trips,
  expenses,
  onSelect,
  onGoEntry,
  onRenameTrip,
  onDeleteTrip,
}: TripCoversProps) {
  const [sheetTrip, setSheetTrip] = useState<string | null>(null)
  const [editingTrip, setEditingTrip] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [city, setCity] = useState('')
  const [year, setYear] = useState('')
  const [month, setMonth] = useState('')
  const [busy, setBusy] = useState(false)

  const cards = useMemo(
    () =>
      trips
        .map((trip) => {
          const rows = expenses.filter((expense) => expense.tripName.trim() === trip.name)
          const totals = currencyTotals(rows)
          const hasPending = rows.some((expense) => Boolean(expense.isPending))
          const { city: cityLabel, period } = splitTripName(trip.name)
          const latest = latestDate(
            rows.map((expense) => expense.date).filter(Boolean).length > 0
              ? rows.map((expense) => expense.date)
              : trip.dates,
          )
          return {
            name: trip.name,
            city: cityLabel,
            period: period || periodFromIso(latest),
            count: rows.length,
            totals,
            hasPending,
            latest,
          }
        })
        .sort(
          (a, b) =>
            // 无日期当成 9999-99-99：降序时排到最前，空串不会被当成最早
            (b.latest || '9999-99-99').localeCompare(a.latest || '9999-99-99') ||
            a.name.localeCompare(b.name, 'zh'),
        ),
    [trips, expenses],
  )

  // 未打开删除确认时为 0，文案不会走到「N 笔账单」
  const deleteCount = confirmDelete
    ? expenses.filter((expense) => expense.tripName.trim() === confirmDelete).length
    : 0

  function openEdit(name: string) {
    const parts = parseTripParts(name)
    setCity(parts.city)
    setYear(parts.year)
    setMonth(parts.month)
    setSheetTrip(null)
    setEditingTrip(name)
  }

  async function confirmEdit() {
    // busy 挡住连点：上一次改名还没回来时不再发第二次
    if (!editingTrip || busy) return
    const place = city.trim()
    if (!place) {
      showToast('请输入城市名')
      return
    }
    const next = `${place}${year}年${Number(month)}月`
    setBusy(true)
    try {
      await onRenameTrip(editingTrip, next)
      setEditingTrip(null)
      showToast('行程已更新')
    } catch (error) {
      // 父级拒绝时保留编辑弹窗，只提示原因；非 Error 也要有一句可读文案
      showToast(error instanceof Error ? error.message : '更新失败')
    } finally {
      // 成功失败都解除 busy，否则确认按钮一直禁用
      setBusy(false)
    }
  }

  async function confirmRemove() {
    if (!confirmDelete || busy) return
    setBusy(true)
    try {
      await onDeleteTrip(confirmDelete)
      setConfirmDelete(null)
      showToast('行程已删除')
    } catch (error) {
      // 删除失败保留确认框，方便重试；非 Error 用固定文案
      showToast(error instanceof Error ? error.message : '删除失败')
    } finally {
      setBusy(false)
    }
  }

  if (cards.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-5 py-20">
        <p className="text-sm font-light text-[#9ca3af]">还没有行程，快去记下第一笔吧</p>
        {onGoEntry ? (
          <button
            type="button"
            className="min-h-11 text-sm font-light text-[#4a5568]"
            onClick={onGoEntry}
          >
            去记账
          </button>
        ) : null}
      </div>
    )
  }

  return (
    <>
      <div className="relative z-0 grid grid-cols-1 gap-4">
        {cards.map((card) => (
          <TripCard
            key={card.name}
            card={card}
            empty={card.count === 0}
            onSelect={() => onSelect(card.name)}
            onLongPress={() => setSheetTrip(card.name)}
          />
        ))}
      </div>

      <TripCoverMenuSheet
        tripName={sheetTrip}
        onClose={() => setSheetTrip(null)}
        onEdit={() => {
          if (sheetTrip) openEdit(sheetTrip)
        }}
        onDelete={() => {
          setConfirmDelete(sheetTrip)
          setSheetTrip(null)
        }}
      />

      <TripCoverEditModal
        open={Boolean(editingTrip)}
        busy={busy}
        city={city}
        year={year}
        month={month}
        onCityChange={setCity}
        onYearChange={setYear}
        onMonthChange={setMonth}
        onClose={() => setEditingTrip(null)}
        onConfirm={() => {
          void confirmEdit()
        }}
      />

      <TripCoverDeleteModal
        open={Boolean(confirmDelete)}
        busy={busy}
        deleteCount={deleteCount}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          void confirmRemove()
        }}
      />
    </>
  )
}
