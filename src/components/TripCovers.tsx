import { useEffect, useMemo, useState } from 'react'
import type { Expense } from '../types'
import { CURRENCIES } from '../types'
import ActionSheet from './ActionSheet'
import CenterModal from './CenterModal'
import { useLongPress } from '../hooks/useLongPress'
import { showToast } from './Toast'
import WheelSelect from './WheelSelect'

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

/** Local SVG illustrations — always under Bing photo as offline fallback. */
const SVG_COVERS = [
  '/images/covers/cover-1.svg',
  '/images/covers/cover-2.svg',
  '/images/covers/cover-3.svg',
  '/images/covers/cover-4.svg',
  '/images/covers/cover-5.svg',
] as const

/** Prefer these full names before truncating to 2–3 chars. */
const LONG_CITY_PREFIXES = [
  '乌鲁木齐',
  '呼和浩特',
  '哈尔滨',
  '石家庄',
  '西双版纳',
  '张家界',
  '景德镇',
  '秦皇岛',
  '连云港',
  '防城港',
  '三亚',
  '鼓浪屿',
] as const

const lineField =
  'w-full min-w-0 border-b border-[#d4d4cf]/80 bg-transparent px-0 py-1.5 font-light text-[#4a5568] focus:outline-none focus:border-b-gray-400'

function hashTripName(name: string): number {
  let sum = 0
  for (const char of name) sum += char.charCodeAt(0)
  return sum
}

/** Strip year-month suffix, then take a short city keyword for search. */
function extractCityKeyword(tripName: string): string {
  const bare = tripName
    .replace(/(\d{4}年\d{1,2}月)$/, '')
    .replace(/\|+/g, ' ')
    .replace(/\s+/g, '')
    .trim()
  for (const prefix of LONG_CITY_PREFIXES) {
    if (bare.startsWith(prefix)) return prefix
  }
  const cjk = bare.match(/^[\u4e00-\u9fff]{2,4}/)
  if (cjk) return cjk[0].slice(0, 3)
  return bare.slice(0, 3) || '旅行'
}

function bingScenicUrl(city: string) {
  const q = encodeURIComponent(`${city} 旅游 风景`)
  // Larger thumb + c=7 (smart crop) so background-size:cover fills the card
  return `https://tse1.mm.bing.net/th?q=${q}&w=1200&h=600&c=7&rs=1`
}

function svgCoverFor(name: string) {
  return SVG_COVERS[hashTripName(name) % SVG_COVERS.length]
}

/** Survives TripCard remount when leaving/returning from明细 — cached imgs often skip onLoad. */
const loadedScenicUrls = new Set<string>()

function preloadScenic(src: string): Promise<boolean> {
  if (loadedScenicUrls.has(src)) return Promise.resolve(true)
  return new Promise((resolve) => {
    const img = new Image()
    img.referrerPolicy = 'no-referrer'
    img.onload = () => {
      loadedScenicUrls.add(src)
      resolve(true)
    }
    img.onerror = () => resolve(false)
    img.src = src
    if (img.complete && img.naturalWidth > 0) {
      loadedScenicUrls.add(src)
      resolve(true)
    }
  })
}

function periodFromIso(date: string) {
  const match = /^(\d{4})-(\d{2})/.exec(date)
  if (!match) return ''
  return `${match[1]}年${Number(match[2])}月`
}

function cleanCityLabel(raw: string): string {
  const cleaned = raw
    .replace(/\|+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || '未命名'
}

function splitTripName(name: string): { city: string; period: string } {
  const match = /^(.*?)(\d{4}年\d{1,2}月)$/.exec(name.trim())
  if (!match) return { city: cleanCityLabel(name), period: '' }
  return { city: cleanCityLabel(match[1]), period: match[2] }
}

function parseTripParts(name: string): { city: string; year: string; month: string } {
  const match = /^(.*?)(\d{4})年(\d{1,2})月$/.exec(name.trim())
  const now = new Date()
  if (!match) {
    return {
      city: cleanCityLabel(name),
      year: String(now.getFullYear()),
      month: String(now.getMonth() + 1),
    }
  }
  return {
    city: cleanCityLabel(match[1]),
    year: match[2],
    month: String(Number(match[3])),
  }
}

function currencyTotals(expenses: Expense[]) {
  const totals = new Map<string, number>()
  for (const expense of expenses) {
    totals.set(expense.currency, (totals.get(expense.currency) ?? 0) + expense.amount)
  }
  const ordered = [
    ...CURRENCIES.filter((currency) => totals.has(currency)),
    ...[...totals.keys()].filter(
      (currency) => !(CURRENCIES as readonly string[]).includes(currency),
    ),
  ]
  return ordered.map((currency) => ({
    currency,
    amount: totals.get(currency) ?? 0,
  }))
}

function latestDate(dates: string[]) {
  return dates.reduce((latest, date) => (date > latest ? date : latest), '')
}

function TripCard({
  card,
  empty,
  onSelect,
  onLongPress,
}: {
  card: {
    name: string
    city: string
    period: string
    count: number
    totals: { currency: string; amount: number }[]
    hasPending: boolean
  }
  empty: boolean
  onSelect: () => void
  onLongPress: () => void
}) {
  const longPress = useLongPress(onLongPress)
  const primary = card.totals[0]
  const secondary = card.totals.slice(1)
  const cityKeyword = extractCityKeyword(card.name)
  const bingSrc = bingScenicUrl(cityKeyword)
  const svgSrc = svgCoverFor(card.name)
  const [photoReady, setPhotoReady] = useState(() => loadedScenicUrls.has(bingSrc))

  useEffect(() => {
    let cancelled = false
    if (loadedScenicUrls.has(bingSrc)) {
      setPhotoReady(true)
      return
    }
    setPhotoReady(false)
    void preloadScenic(bingSrc).then((ok) => {
      if (!cancelled) setPhotoReady(ok)
    })
    return () => {
      cancelled = true
    }
  }, [bingSrc])

  if (empty) {
    return (
      <button
        type="button"
        className="relative min-h-[140px] w-full overflow-hidden rounded-2xl border border-dashed border-[#d4d4cf]/60 bg-white text-left opacity-70 shadow-[0_4px_16px_rgba(0,0,0,0.03)] transition-opacity duration-300 active:opacity-60 select-none"
        onPointerDown={longPress.onPointerDown}
        onPointerUp={longPress.onPointerUp}
        onPointerLeave={longPress.onPointerLeave}
        onPointerCancel={longPress.onPointerCancel}
        onClickCapture={(event) => {
          if (longPress.suppressClickAfterLongPress(event)) return
        }}
        onClick={(event) => {
          if (longPress.suppressClickAfterLongPress(event)) return
          onSelect()
        }}
      >
        <div className="relative z-20 flex h-full min-h-[140px] w-full flex-col justify-between p-5">
          <p className="truncate text-base font-light text-[#4a5568]">{card.city}</p>
          <p className="text-sm font-light text-[#9ca3af]">暂无开销</p>
        </div>
      </button>
    )
  }

  return (
    <button
      type="button"
      className="relative block min-h-[140px] w-full overflow-hidden rounded-2xl border border-white/40 bg-transparent p-0 text-left shadow-[0_4px_18px_rgba(0,0,0,0.08)] transition-opacity duration-300 active:opacity-80 select-none"
      onPointerDown={longPress.onPointerDown}
      onPointerUp={longPress.onPointerUp}
      onPointerLeave={longPress.onPointerLeave}
      onPointerCancel={longPress.onPointerCancel}
      onClickCapture={(event) => {
        if (longPress.suppressClickAfterLongPress(event)) return
      }}
      onClick={(event) => {
        if (longPress.suppressClickAfterLongPress(event)) return
        onSelect()
      }}
    >
      {/* z-0: full-bleed photo — URL remembered across remount so返回明细不会丢图 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 bg-cover bg-center bg-no-repeat transition-opacity duration-300"
        style={{
          backgroundImage: `url("${photoReady ? bingSrc : svgSrc}")`,
          opacity: photoReady ? 1 : 0.35,
        }}
      />

      {/* z-10: bottom fog only — top scenery stays sharp */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-white/90 via-white/30 to-transparent"
      />

      {/* z-20: content */}
      <div className="relative z-20 flex h-full min-h-[140px] w-full flex-col justify-between p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 truncate text-base font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
            {card.city}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            {card.hasPending ? (
              <span
                className="pending-dot h-1.5 w-1.5 rounded-full bg-[#e8c4a0]"
                title="含待同步"
                aria-label="含待同步"
              />
            ) : null}
            <p className="rounded-md px-2 py-0.5 text-xs font-light text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
              {card.period || '—'}
            </p>
          </div>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 text-left">
            {primary ? (
              <>
                <p className="flex items-baseline gap-1">
                  <span className="text-xs font-medium tracking-wide text-[#374151]">
                    {primary.currency}
                  </span>
                  <span className="text-3xl font-medium leading-none tracking-tight tabular-nums text-[#111827]">
                    {primary.amount.toFixed(2)}
                  </span>
                </p>
                {secondary.length > 0 ? (
                  <p className="mt-1 text-xs font-medium text-[#4b5563]">
                    {secondary
                      .map((item) => `${item.currency} ${item.amount.toFixed(2)}`)
                      .join(' · ')}
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
          <span className="shrink-0 text-xs font-medium text-[#4b5563]">查看明细 →</span>
        </div>
      </div>
    </button>
  )
}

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
            (b.latest || '9999-99-99').localeCompare(a.latest || '9999-99-99') ||
            a.name.localeCompare(b.name, 'zh'),
        ),
    [trips, expenses],
  )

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

  const yearOptions = Array.from({ length: 11 }, (_, index) => {
    const option = String(2020 + index)
    return { value: option, label: `${option}年` }
  })
  const monthOptions = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: `${index + 1}月`,
  }))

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

      <ActionSheet
        open={Boolean(sheetTrip)}
        title={sheetTrip ? splitTripName(sheetTrip).city : undefined}
        onClose={() => setSheetTrip(null)}
        actions={[
          {
            label: '编辑行程',
            onClick: () => {
              if (sheetTrip) openEdit(sheetTrip)
            },
          },
          {
            label: '删除行程',
            danger: true,
            onClick: () => {
              setConfirmDelete(sheetTrip)
              setSheetTrip(null)
            },
          },
        ]}
      />

      <CenterModal
        open={Boolean(editingTrip)}
        title="编辑行程"
        onClose={() => setEditingTrip(null)}
        onConfirm={() => {
          void confirmEdit()
        }}
        confirmDisabled={busy}
      >
        <div className="space-y-5 px-5 pb-2 pt-2">
          <label className="block space-y-1">
            <span className="text-xs font-light text-[#787774]">城市</span>
            <input
              className={lineField}
              type="text"
              value={city}
              onChange={(event) => setCity(event.target.value)}
            />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <div className="min-w-0">
              <span className="mb-1.5 block text-xs font-light text-[#787774]">年份</span>
              <WheelSelect title="选择年份" options={yearOptions} value={year} onChange={setYear} />
            </div>
            <div className="min-w-0">
              <span className="mb-1.5 block text-xs font-light text-[#787774]">月份</span>
              <WheelSelect
                title="选择月份"
                options={monthOptions}
                value={month}
                onChange={setMonth}
                infinite
              />
            </div>
          </div>
        </div>
      </CenterModal>

      <CenterModal
        open={Boolean(confirmDelete)}
        title="删除行程"
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          void confirmRemove()
        }}
        confirmLabel="删除"
        confirmDisabled={busy}
      >
        <p className="px-5 py-4 text-center text-sm font-light text-[#787774]">
          {deleteCount > 0
            ? `将同时删除该行程下的 ${deleteCount} 笔账单，确定继续？`
            : '确定删除这个空行程吗？'}
        </p>
      </CenterModal>
    </>
  )
}
