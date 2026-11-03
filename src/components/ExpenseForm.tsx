import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { loadDefaultCurrency } from '../storage'
import type { Category, Expense } from '../types'
import { CATEGORIES, CURRENCIES, PAYMENT_METHODS } from '../types'
import { CARD_SURFACE, CATEGORY_PILL_IDLE, CATEGORY_PILL_SELECTED } from '../theme'
import DatePicker from './DatePicker'
import { DROPDOWN_PANEL_COMPACT } from './dropdownStyles'
import LineSelect from './LineSelect'
import TimePicker from './TimePicker'
import { showToast } from './Toast'

type ExpenseDraft = Omit<
  Expense,
  'id' | 'createdById' | 'createdByName' | 'created' | 'isPending'
>
type FormDraft = Omit<ExpenseDraft, 'amount'> & { amount: string }

/** Shared underline control — keep height/padding identical for side-by-side fields. */
const underlineField =
  'box-border flex h-8 w-full min-w-0 items-center border-0 border-b border-gray-200 bg-transparent px-0 py-0 text-sm font-light leading-none text-[#37352f] outline-none transition-colors duration-500 ease-in-out focus:border-b-gray-400 focus:outline-none'

const softField = `${underlineField} scroll-mb-[120px] placeholder:text-[#9b9a97]`

const lineField = `${underlineField} scroll-mb-[120px] placeholder:text-[#9b9a97]`

/** Kept for payload compatibility; receipt UI removed. */
function preservedReceipt(initial?: Expense) {
  return initial?.receipt ?? ''
}

function todayLocal(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function defaultDateForTrip(dates: string[], today: string): string {
  const valid = dates.filter((date) => /^\d{4}-\d{2}-\d{2}/.test(date)).sort()
  if (valid.length === 0) return today
  const earliest = valid[0]
  const latest = valid[valid.length - 1]
  if (today >= earliest && today <= latest) return today
  return latest
}

function datesFor(trips: { name: string; dates: string[] }[], name: string): string[] {
  return trips.find((trip) => trip.name === name)?.dates ?? []
}

type TripChoice = {
  name: string
  dates: string[]
}

type TripOverview = {
  name: string
  count: number
  totals: { currency: string; amount: number }[]
}

function formatPrimaryAmount(currency: string, amount: number) {
  const value = amount.toFixed(2)
  return currency === 'CNY' || currency === '¥' ? `¥${value}` : `${currency} ${value}`
}

type ExpenseFormProps = {
  initial?: Expense
  trips: TripChoice[]
  currentTrip: string | null
  /** Mini trip scorecard under the form (entry tab). */
  tripOverview?: TripOverview | null
  /** Entry tab: lock height, scroll middle, pin submit. List compose uses flow. */
  fillHeight?: boolean
  onSubmit: (draft: ExpenseDraft) => void
}

function CurrencyTrigger({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative z-20 shrink-0">
      <button
        type="button"
        className="text-base font-medium tracking-wide text-[#787774] transition-opacity active:opacity-70"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
      >
        {value}
      </button>
      {open ? (
        <ul id={listId} role="listbox" className={DROPDOWN_PANEL_COMPACT}>
          {CURRENCIES.map((currency) => (
            <li key={currency}>
              <button
                type="button"
                role="option"
                aria-selected={currency === value}
                className={`flex min-h-10 w-full items-center px-3 text-left text-sm font-light ${
                  currency === value ? 'text-[#37352f]' : 'text-[#787774]'
                }`}
                onClick={() => {
                  onChange(currency)
                  setOpen(false)
                }}
              >
                {currency}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

export default function ExpenseForm({
  initial,
  trips,
  currentTrip,
  tripOverview,
  fillHeight = false,
  onSubmit,
}: ExpenseFormProps) {
  const startingTrip = initial?.tripName.trim() || currentTrip?.trim() || ''
  const [draft, setDraft] = useState<FormDraft>({
    date: initial?.date ?? defaultDateForTrip(datesFor(trips, startingTrip), todayLocal()),
    time: initial?.time ?? '',
    location: initial?.location ?? '',
    tripName: startingTrip,
    category: initial?.category ?? ('' as Category),
    item: initial?.item ?? '',
    amount: initial ? String(initial.amount) : '',
    currency: initial?.currency ?? loadDefaultCurrency(),
    paymentMethod: initial?.paymentMethod ?? '',
    receipt: preservedReceipt(initial),
    note: initial?.note ?? '',
  })

  /** Sync trip name only — never wipe amount / category / item. */
  useEffect(() => {
    if (initial) return
    const next = currentTrip?.trim() || ''
    if (!next) return
    setDraft((current) =>
      current.tripName === next ? current : { ...current, tripName: next },
    )
  }, [currentTrip, initial])

  function update(field: keyof FormDraft, value: string) {
    setDraft((current) => {
      if (field === 'category') {
        return { ...current, category: value as Category }
      }
      return { ...current, [field]: value }
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const tripName = (initial?.tripName || currentTrip || draft.tripName).trim()
    if (!tripName) {
      showToast('请先选择行程')
      return
    }

    const amount = Number(draft.amount)
    const item = draft.item.trim()
    const categoryMissing = !(CATEGORIES as readonly string[]).includes(draft.category)
    if (
      categoryMissing ||
      item === '' ||
      draft.date.trim() === '' ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      showToast('请选择类别，并填写日期、项目和大于 0 的金额')
      return
    }

    onSubmit({
      date: draft.date,
      time: draft.time.trim(),
      location: draft.location.trim(),
      tripName,
      category: draft.category,
      item,
      amount,
      currency: draft.currency,
      paymentMethod: draft.paymentMethod,
      receipt: preservedReceipt(initial),
      note: draft.note.trim(),
    })

    if (!initial) {
      setDraft((current) => ({
        ...current,
        category: '' as Category,
        item: '',
        amount: '',
        time: '',
        paymentMethod: '',
        receipt: '',
        note: '',
      }))
    }
  }

  const primaryTotal = tripOverview?.totals[0]
  const secondaryTotals = tripOverview?.totals.slice(1) ?? []
  const progressStrip = tripOverview ? (
    <div className="mb-6 flex shrink-0 items-center justify-between gap-3 rounded-xl bg-[#fafaf8] px-4 py-3">
      <p className="shrink-0 text-[11px] font-light text-[#b0b8c4]">本次行程已记</p>
      <div className="min-w-0 text-right">
        {tripOverview.count > 0 && primaryTotal ? (
          <>
            <p className="truncate text-sm font-medium tracking-wide text-[#37352f]">
              {tripOverview.count} 笔 · {formatPrimaryAmount(primaryTotal.currency, primaryTotal.amount)}
            </p>
            {secondaryTotals.length > 0 ? (
              <p className="mt-0.5 truncate text-[10px] font-light tracking-wide text-[#9ca3af]">
                {secondaryTotals
                  .map((row) => `${row.currency} ${row.amount.toFixed(2)}`)
                  .join(' · ')}
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-sm font-light text-[#9ca3af]">暂无记录</p>
        )}
      </div>
    </div>
  ) : null

  const formBlock = (
    <div className="space-y-3">
      <div className="relative z-20 overflow-visible rounded-2xl bg-gray-100/70 px-3 py-3">
        <div className="relative flex items-baseline gap-2 overflow-visible">
          <CurrencyTrigger
            value={draft.currency}
            onChange={(value) => update('currency', value)}
          />
          <input
            className="min-w-0 flex-1 scroll-mb-[120px] appearance-none border-none bg-transparent text-5xl font-light leading-none tracking-wide text-[#37352f] outline-none placeholder:text-[#d4d4cf] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            inputMode="decimal"
            type="number"
            step="any"
            min="0"
            placeholder="0.00"
            value={draft.amount}
            onChange={(event) => update('amount', event.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-light text-[#787774]">类别</p>
        <div className="grid grid-cols-3 gap-1.5">
          {CATEGORIES.map((category) => {
            const selected = draft.category === category
            return (
              <button
                key={category}
                type="button"
                className={`flex h-8 items-center justify-center rounded-full text-sm font-light transition-colors duration-150 active:scale-95 ${
                  selected ? CATEGORY_PILL_SELECTED[category] : CATEGORY_PILL_IDLE
                }`}
                onClick={() => update('category', category)}
              >
                {category}
              </button>
            )
          })}
        </div>
      </div>

      {/* Compact card: content-sized only — no flex-1 / justify-between. */}
      <div className={`relative z-10 space-y-3 overflow-visible rounded-2xl ${CARD_SURFACE} px-4 pt-3 pb-8`}>
        <label className="block space-y-0.5">
          <span className="text-xs font-light text-[#787774]">项目/说明</span>
          <input
            className={lineField}
            type="text"
            value={draft.item}
            onChange={(event) => update('item', event.target.value)}
          />
        </label>

        <div className="grid grid-cols-2 gap-x-3">
          <label className="block min-w-0 scroll-mb-[120px] space-y-0.5">
            <span className="text-xs font-light text-[#9ca3af]">日期</span>
            <DatePicker value={draft.date} onChange={(value) => update('date', value)} />
          </label>
          <label className="block min-w-0 scroll-mb-[120px] space-y-0.5">
            <span className="text-xs font-light text-[#9ca3af]">时间</span>
            <TimePicker value={draft.time} onChange={(value) => update('time', value)} />
          </label>
        </div>

        <div className="grid grid-cols-2 items-end gap-x-3">
          <label className="block min-w-0 scroll-mb-[120px] space-y-0.5">
            <span className="text-xs font-light text-[#9ca3af]">支付方式</span>
            <LineSelect
              value={draft.paymentMethod}
              onChange={(value) => update('paymentMethod', value)}
              placeholder="可不填"
              options={PAYMENT_METHODS.map((method) => ({ value: method, label: method }))}
            />
          </label>
          <label className="block min-w-0 scroll-mb-[120px] space-y-0.5">
            <span className="text-xs font-light text-[#9ca3af]">备注</span>
            <input
              className={softField}
              type="text"
              value={draft.note}
              onChange={(event) => update('note', event.target.value)}
              placeholder="可选"
            />
          </label>
        </div>
      </div>
    </div>
  )

  const submitButton = (
    <button
      className="w-full rounded-xl bg-[#4a5568] px-5 py-3 font-light text-white transition-opacity duration-300 active:opacity-80"
      type="submit"
    >
      {initial ? '保存修改' : '记下这笔'}
    </button>
  )

  if (fillHeight) {
    return (
      <form
        className="flex min-h-0 flex-1 flex-col overflow-hidden pt-3"
        onSubmit={handleSubmit}
      >
        <div className="mb-auto min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-hide">
          {formBlock}
        </div>
        <div className="relative flex-none bg-[#f5f5f4] pt-4 pb-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-gradient-to-t from-[#f5f5f4] to-transparent"
          />
          {progressStrip}
          {submitButton}
        </div>
      </form>
    )
  }

  return (
    <form className="space-y-3 overflow-visible pt-3" onSubmit={handleSubmit}>
      {formBlock}
      {progressStrip ? <div className="mt-6">{progressStrip}</div> : null}
      <div className="pt-3 pb-2">{submitButton}</div>
    </form>
  )
}
