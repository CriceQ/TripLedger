/**
 * @file 行程封面卡片（必应风景图 + 本地 SVG 兜底）
 * @description
 * 每张卡展示城市、周期和分币种合计；长按进多选；「…」打开编辑或删除。
 */
import { useEffect, useMemo, useState } from 'react'
import type { Expense } from '@/types'
import TripCard from '@/components/business/TripCard'
import TripCoverDeleteModal from '@/components/business/TripCoverDeleteModal'
import TripCoverEditModal from '@/components/business/TripCoverEditModal'
import TripCoverMenuSheet from '@/components/business/TripCoverMenuSheet'
import {
  BatchDeleteConfirmModal,
  SelectModeDeleteBar,
  SelectModeHeader,
} from '@/components/ui/SelectModeChrome'
import { showToast } from '@/components/ui/Toast'
import { useListSelectMode } from '@/hooks/useListSelectMode'
import {
  compareTripNamesByPeriodDesc,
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
  onDeleteTrips: (names: string[]) => Promise<void>
  /** 通知外层隐藏页头 / 禁用下拉刷新 */
  onSelectModeChange?: (active: boolean) => void
}

/**
 * @description 行程封面列表。长按多选批量删除；「…」可改名或单删。
 */
export default function TripCovers({
  trips,
  expenses,
  onSelect,
  onGoEntry,
  onRenameTrip,
  onDeleteTrip,
  onDeleteTrips,
  onSelectModeChange,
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
            (b.latest || '9999-99-99').localeCompare(a.latest || '9999-99-99') ||
            compareTripNamesByPeriodDesc(a.name, b.name),
        ),
    [trips, expenses],
  )

  const itemIds = useMemo(() => cards.map((card) => card.name), [cards])

  const select = useListSelectMode({
    itemIds,
    historyKey: 'trip-select',
    onEnterSideEffects: () => {
      setSheetTrip(null)
      setEditingTrip(null)
      setConfirmDelete(null)
    },
  })

  useEffect(() => {
    onSelectModeChange?.(select.selectMode)
  }, [select.selectMode, onSelectModeChange])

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
      showToast(error instanceof Error ? error.message : '更新失败')
    } finally {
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
      showToast(error instanceof Error ? error.message : '删除失败')
    } finally {
      setBusy(false)
    }
  }

  async function confirmBatchDelete() {
    if (select.batchDeleting || select.selectedCount === 0) return
    const names = itemIds.filter((id) => select.selectedIds.has(id))
    if (names.length === 0) return
    select.setBatchDeleting(true)
    try {
      await onDeleteTrips(names)
      select.setConfirmOpen(false)
      select.exitSelectMode()
      showToast(`已删除 ${names.length} 个行程`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '删除失败')
    } finally {
      select.setBatchDeleting(false)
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
      {select.selectMode ? (
        <div className="sticky top-0 z-30 -mx-6 mb-3 bg-[#f5f5f4]">
          <SelectModeHeader
            selectedCount={select.selectedCount}
            allSelected={select.allSelected}
            onCancel={select.exitSelectMode}
            onToggleSelectAll={select.toggleSelectAll}
            withSafeArea
          />
        </div>
      ) : null}

      <div className={`relative z-0 grid grid-cols-1 gap-4 ${select.selectMode ? 'pb-40' : ''}`}>
        {cards.map((card) => (
          <TripCard
            key={card.name}
            card={card}
            empty={card.count === 0}
            selectMode={select.selectMode}
            checked={select.selectedIds.has(card.name)}
            onSelect={() => onSelect(card.name)}
            onEnterSelect={() => select.enterSelectMode(card.name)}
            onToggleSelect={() => select.toggleSelect(card.name)}
            onMore={() => setSheetTrip(card.name)}
          />
        ))}
      </div>

      {select.selectMode ? (
        <SelectModeDeleteBar
          disabled={select.selectedCount === 0}
          deleting={select.batchDeleting}
          aboveBottomNav
          onDelete={() => {
            if (select.selectedCount === 0) {
              showToast('请先选择行程')
              return
            }
            select.setConfirmOpen(true)
          }}
        />
      ) : null}

      <BatchDeleteConfirmModal
        open={select.confirmOpen}
        title="危险操作"
        deleting={select.batchDeleting}
        confirmDisabled={select.batchDeleting || select.selectedCount === 0}
        confirmLabel="确认删除"
        onClose={() => select.setConfirmOpen(false)}
        onConfirm={() => {
          void confirmBatchDelete()
        }}
      >
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          选中的行程下包含所有账单，删除后行程及账单将彻底清空！是否确认删除？
        </p>
      </BatchDeleteConfirmModal>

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
        open={Boolean(editingTrip) && !select.selectMode}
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
        open={Boolean(confirmDelete) && !select.selectMode}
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
