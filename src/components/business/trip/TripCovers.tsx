// size-exempt: 足迹行程封面列表含搜索/多选/删改与邮票明信片双卡切换，状态机一体强相关不可拆
/**
 * @file 行程封面列表（复古邮票卡：左实景 + 右排版）
 * @description
 * 每张卡展示城市、周期和分币种合计；「管理」进多选；长按打开单条编辑；「…」打开菜单。
 * 支持按行程年月 / 创建时间双排序，偏好写入 localStorage。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Expense } from '@/types'
import TripCard from '@/components/business/trip/TripCard'
import TripCoverDeleteModal from '@/components/business/trip/TripCoverDeleteModal'
import TripCoverEditModal from '@/components/business/trip/TripCoverEditModal'
import TripCoverMenuSheet from '@/components/business/trip/TripCoverMenuSheet'
import SharePreviewModal from '@/components/business/shared/SharePreviewModal'
import { SortArrowIcon } from '@/components/layout/icons'
import {
  BatchDeleteConfirmModal,
  SelectModeDeleteBar,
  SelectModeHeader,
} from '@/components/ui/SelectModeChrome'
import BusyOverlay from '@/components/ui/BusyOverlay'
import { showToast } from '@/components/ui/Toast'
import {
  captureSummaryCardElement,
  lightHaptic,
  shareSummaryImageDataUrl,
} from '@/lib/shareSummaryCard'
import { useListSelectMode } from '@/hooks/useListSelectMode'
import {
  loadTripSortPref,
  saveTripSortPref,
  type TripSortBy,
} from '@/lib/storage'
import {
  composeTripName,
  isDailyTripName,
} from '@/components/business/trip/createTripModalHelpers'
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
  tripBudgets: Record<string, number | null>
  /** 行程名 → 服务端创建时间 ISO */
  tripCreated: Record<string, string>
  /** 防抖后的搜索词；按行程名 / 城市模糊过滤 */
  searchQuery?: string
  onSelect: (tripName: string) => void
  onGoEntry?: () => void
  onRenameTrip: (
    oldName: string,
    newName: string,
    budget?: number | null,
  ) => Promise<void>
  onDeleteTrip: (name: string) => Promise<void>
  onDeleteTrips: (names: string[]) => Promise<void>
  /** 导出某行程下账单 */
  onExportTrip: (tripName: string) => void
  /** 通知外层隐藏页头 / 禁用下拉刷新 */
  onSelectModeChange?: (active: boolean) => void
  /** 把「进入多选」交给页头「管理」按钮调用 */
  onProvideEnterManage?: (enter: () => void) => void
  /** 日常账本：空态文案按「月份账单」表述 */
  dailyMode?: boolean
}

function parseBudgetInput(raw: string): number | null | 'invalid' {
  const text = raw.trim()
  if (!text) return null
  const n = Number(text.replace(/,/g, ''))
  if (!Number.isFinite(n) || n < 0) return 'invalid'
  if (n === 0) return null
  return n
}

/**
 * @description 行程封面列表。「管理」多选批量删除；长按/「…」可改名或单删。
 */
export default function TripCovers({
  trips,
  expenses,
  tripBudgets,
  tripCreated,
  searchQuery = '',
  onSelect,
  onGoEntry,
  onRenameTrip,
  onDeleteTrip,
  onDeleteTrips,
  onExportTrip,
  onSelectModeChange,
  onProvideEnterManage,
  dailyMode = false,
}: TripCoversProps) {
  const [sheetTrip, setSheetTrip] = useState<string | null>(null)
  const [editingTrip, setEditingTrip] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [city, setCity] = useState('')
  const [year, setYear] = useState('')
  const [month, setMonth] = useState('')
  const [budgetText, setBudgetText] = useState('')
  const [busy, setBusy] = useState(false)
  const [tripSortBy, setTripSortBy] = useState<TripSortBy>(loadTripSortPref)
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [sharingOut, setSharingOut] = useState(false)

  const cards = useMemo(() => {
    function resolveCreated(tripName: string, rows: Expense[]): string {
      const fromTrip = (tripCreated[tripName] ?? '').trim()
      if (fromTrip) return fromTrip
      // 无行程表 created 时：用该行程账单里最早的记录时间兜底，避免排序键全空
      let earliest = ''
      for (const row of rows) {
        const c = (row.created || '').trim()
        if (!c) continue
        if (!earliest || c < earliest) earliest = c
      }
      return earliest
    }

    return trips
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
          budget: tripBudgets[trip.name] ?? null,
          hasPending,
          latest,
          created: resolveCreated(trip.name, rows),
        }
      })
      .sort((a, b) => {
        if (tripSortBy === 'created') {
          const ac = a.created.trim()
          const bc = b.created.trim()
          if (ac !== bc) {
            if (!ac) return 1
            if (!bc) return -1
            return ac < bc ? 1 : -1
          }
          return compareTripNamesByPeriodDesc(a.name, b.name)
        }
        return compareTripNamesByPeriodDesc(a.name, b.name)
      })
  }, [trips, expenses, tripBudgets, tripCreated, tripSortBy])

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return cards
    return cards.filter((card) => {
      const name = card.name.toLowerCase()
      const city = card.city.toLowerCase()
      return name.includes(q) || city.includes(q)
    })
  }, [cards, searchQuery])

  function toggleTripSort() {
    const next: TripSortBy = tripSortBy === 'tripDate' ? 'created' : 'tripDate'
    setTripSortBy(next)
    saveTripSortPref(next)
  }

  const itemIds = useMemo(
    () => filteredCards.map((card) => card.name),
    [filteredCards],
  )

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

  const enterManageRef = useRef(select.enterSelectMode)
  enterManageRef.current = select.enterSelectMode
  useEffect(() => {
    onProvideEnterManage?.(() => {
      enterManageRef.current()
    })
  }, [onProvideEnterManage])

  const deleteCount = confirmDelete
    ? expenses.filter((expense) => expense.tripName.trim() === confirmDelete).length
    : 0

  function openEdit(name: string) {
    const parts = parseTripParts(name)
    setCity(parts.city)
    setYear(parts.year)
    setMonth(parts.month)
    const existing = tripBudgets[name]
    setBudgetText(existing != null && existing > 0 ? String(existing) : '')
    setSheetTrip(null)
    setEditingTrip(name)
  }

  async function shareTripPoster(name: string) {
    setSheetTrip(null)
    const el = document.querySelector(
      `[data-trip-card="${CSS.escape(name)}"]`,
    ) as HTMLElement | null
    if (!el) {
      showToast('生成失败：找不到行程卡片')
      return
    }
    showToast('正在生成海报...')
    try {
      const dataUrl = await captureSummaryCardElement(el)
      setPreviewImage(dataUrl)
      setPreviewOpen(true)
      lightHaptic()
    } catch (error) {
      const message = error instanceof Error ? error.message : '生成失败'
      showToast(message.startsWith('生成') ? message : `生成失败：${message}`)
    }
  }

  async function confirmSharePoster() {
    if (!previewImage || sharingOut) return
    setSharingOut(true)
    try {
      await shareSummaryImageDataUrl(previewImage)
      setPreviewOpen(false)
      setPreviewImage(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : '分享失败'
      if (!/abort|cancel|取消/i.test(message)) {
        showToast(message.startsWith('分享') ? message : `分享失败：${message}`)
      }
      setPreviewOpen(false)
      setPreviewImage(null)
    } finally {
      setSharingOut(false)
    }
  }

  async function confirmEdit() {
    if (!editingTrip || busy) return
    const place = city.trim()
    if (!place) {
      showToast('请输入城市名')
      return
    }
    const budget = parseBudgetInput(budgetText)
    if (budget === 'invalid') {
      showToast('请输入有效的预算金额')
      return
    }
    // 日常名保留「…月日常」；年月只拼一次，避免叠成「…日常2026年11月」
    const next = composeTripName(
      place,
      year,
      month,
      isDailyTripName(editingTrip) || isDailyTripName(place),
    )
    setBusy(true)
    try {
      await onRenameTrip(editingTrip, next, budget)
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
      showToast('已成功删除')
    } catch (error) {
      showToast(
        error instanceof Error ? `删除失败，请重试：${error.message}` : '删除失败，请重试',
      )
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
      showToast('已成功删除')
    } catch (error) {
      showToast(
        error instanceof Error ? `删除失败，请重试：${error.message}` : '删除失败，请重试',
      )
    } finally {
      select.setBatchDeleting(false)
    }
  }

  if (cards.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-5 py-20">
        <p className="text-sm font-light text-mute-soft">
          {dailyMode
            ? '本月还没有账单，去记一笔就会自动出现月份卡片'
            : '还没有行程，快去记下第一笔吧'}
        </p>
        {onGoEntry ? (
          <button
            type="button"
            className="min-h-11 text-sm font-light text-ink"
            onClick={onGoEntry}
          >
            去记账
          </button>
        ) : null}
      </div>
    )
  }

  const searching = searchQuery.trim().length > 0

  if (searching && filteredCards.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-sm font-light text-mute-warm-soft">没有找到相关行程</p>
      </div>
    )
  }

  return (
    <>
      {select.selectMode ? (
        <div className="sticky top-0 z-30 -mx-6 mb-3 bg-canvas">
          <SelectModeHeader
            selectedCount={select.selectedCount}
            allSelected={select.allSelected}
            onCancel={select.exitSelectMode}
            onToggleSelectAll={select.toggleSelectAll}
            withSafeArea
          />
        </div>
      ) : (
        <div className="mb-3 mt-0.5 flex items-center justify-between gap-3 px-0.5">
          <p className="min-w-0 truncate text-[11px] font-light text-mute">
            共 {filteredCards.length} {dailyMode ? '个月' : '本'}
          </p>
          <button
            type="button"
            aria-label={
              tripSortBy === 'tripDate'
                ? '当前按行程时间，点击改为按创建时间'
                : '当前按创建时间，点击改为按行程时间'
            }
            className="flex shrink-0 items-center gap-1 px-0.5 py-0.5 text-[11px] font-light text-mute transition-opacity active:opacity-60"
            onClick={toggleTripSort}
          >
            <SortArrowIcon flipped={tripSortBy === 'created'} />
            <span key={tripSortBy} className="soft-enter whitespace-nowrap">
              {tripSortBy === 'tripDate' ? '按行程时间' : '按创建时间'}
            </span>
          </button>
        </div>
      )}

      <div
        key={`trips-${tripSortBy}-${searchQuery}`}
        className={`soft-enter relative z-0 grid grid-cols-1 gap-4 ${
          select.selectMode ? 'pb-40' : ''
        }`}
      >
        {filteredCards.map((card) => (
          <TripCard
            key={card.name}
            card={card}
            empty={card.count === 0}
            selectMode={select.selectMode}
            checked={select.selectedIds.has(card.name)}
            onSelect={() => onSelect(card.name)}
            onLongPress={() => setSheetTrip(card.name)}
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
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-mute-soft">
          选中的行程下包含所有账单，删除后行程及账单将彻底清空！是否确认删除？
        </p>
      </BatchDeleteConfirmModal>

      <TripCoverMenuSheet
        tripName={sheetTrip}
        onClose={() => setSheetTrip(null)}
        onEdit={() => {
          if (sheetTrip) openEdit(sheetTrip)
        }}
        onShare={() => {
          if (sheetTrip) void shareTripPoster(sheetTrip)
        }}
        onExport={() => {
          if (!sheetTrip) return
          const name = sheetTrip
          setSheetTrip(null)
          onExportTrip(name)
        }}
        onDelete={() => {
          setConfirmDelete(sheetTrip)
          setSheetTrip(null)
        }}
      />

      <SharePreviewModal
        open={previewOpen && !select.selectMode}
        previewImage={previewImage}
        sharing={sharingOut}
        onClose={() => {
          setPreviewOpen(false)
          setPreviewImage(null)
        }}
        onShare={() => {
          void confirmSharePoster()
        }}
      />

      <TripCoverEditModal
        open={Boolean(editingTrip) && !select.selectMode}
        busy={busy}
        city={city}
        year={year}
        month={month}
        budgetText={budgetText}
        onCityChange={setCity}
        onYearChange={setYear}
        onMonthChange={setMonth}
        onBudgetChange={setBudgetText}
        onClose={() => setEditingTrip(null)}
        onConfirm={() => {
          void confirmEdit()
        }}
      />

      <TripCoverDeleteModal
        open={Boolean(confirmDelete) && !select.selectMode}
        busy={busy}
        deleteCount={deleteCount}
        onClose={() => {
          if (busy) return
          setConfirmDelete(null)
        }}
        onConfirm={() => {
          void confirmRemove()
        }}
      />

      <BusyOverlay
        open={(busy && Boolean(confirmDelete)) || select.batchDeleting}
        message="正在清理数据，请稍候..."
      />
    </>
  )
}
