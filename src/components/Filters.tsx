import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { DROPDOWN_PANEL } from './dropdownStyles'
import LineSelect from './LineSelect'
import type { Expense } from '../types'

export type ExpenseFilters = {
  period: string
  location: string
}

const lineField =
  'w-full min-w-0 border-b border-[#d4d4cf] bg-transparent px-0 py-1.5 text-sm font-light text-[#4a5568] transition-colors duration-500 ease-in-out focus:outline-none focus:border-b-gray-400 placeholder:text-[#9ca3af]'

const fieldLabel = 'mb-1.5 block text-xs font-light text-[#9ca3af]'

const actionButton =
  'flex items-center gap-1.5 text-sm font-light text-[#787774] hover:text-[#4a5568] active:opacity-70 transition-colors duration-500 min-h-[44px] py-2'

function DownloadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 4v11" strokeLinecap="round" />
      <path d="M8 11l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 20h14" strokeLinecap="round" />
    </svg>
  )
}

function UploadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 20V9" strokeLinecap="round" />
      <path d="M8 13l4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 4h14" strokeLinecap="round" />
    </svg>
  )
}

function periodOptions(expenses: Expense[]) {
  const months = new Set<string>()
  for (const expense of expenses) {
    const match = /^(\d{4})-(\d{2})/.exec(expense.date)
    if (!match) continue
    months.add(`${match[1]}-${match[2]}`)
  }

  return [
    { value: '', label: '全部时间' },
    ...[...months].sort((a, b) => b.localeCompare(a)).map((month) => ({
      value: month,
      label: `${month.slice(0, 4)}年${Number(month.slice(5))}月`,
    })),
  ]
}

function knownLocations(expenses: Expense[]) {
  return [...new Set(expenses.map((expense) => expense.location.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'zh'),
  )
}

type FiltersProps = {
  filters: ExpenseFilters
  expenses: Expense[]
  onChange: (filters: ExpenseFilters) => void
  onExport: () => void
  onImport: (file: File) => void
}

export default function Filters({ filters, expenses, onChange, onExport, onImport }: FiltersProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const locationRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const [open, setOpen] = useState(false)
  const periods = useMemo(() => periodOptions(expenses), [expenses])
  const locations = useMemo(() => knownLocations(expenses), [expenses])
  const query = filters.location.trim().toLowerCase()
  const matches = query
    ? locations.filter((location) => location.toLowerCase().includes(query))
    : []
  const showList = open && matches.length > 0

  useEffect(() => {
    if (!open) return

    function onPointerDown(event: MouseEvent) {
      if (!locationRef.current?.contains(event.target as Node)) setOpen(false)
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div className="border-t border-[#d4d4cf]/60 pt-8">
      <div className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <label className="block min-w-0 flex-1">
            <span className={fieldLabel}>时间</span>
            <LineSelect
              allowClear={false}
              options={periods}
              placeholder="全部时间"
              value={filters.period}
              onChange={(period) => onChange({ ...filters, period })}
            />
          </label>
          <div className="flex shrink-0 items-center gap-3">
            <button className={actionButton} type="button" onClick={onExport}>
              <DownloadIcon />
              导出
            </button>
            <button
              className={actionButton}
              type="button"
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadIcon />
              导入
            </button>
            <input
              ref={fileInputRef}
              className="hidden"
              type="file"
              accept=".csv"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) onImport(file)
                event.target.value = ''
              }}
            />
          </div>
        </div>

        <div ref={locationRef} className="relative min-w-0">
          <label className="block">
            <span className={fieldLabel}>地点</span>
            <input
              className={`${lineField} h-10`}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showList}
              aria-controls={listId}
              placeholder="城市/地点"
              value={filters.location}
              onChange={(event) => {
                onChange({ ...filters, location: event.target.value })
                setOpen(true)
              }}
              onFocus={() => setOpen(true)}
            />
          </label>
          {showList ? (
            <div id={listId} role="listbox" className={DROPDOWN_PANEL}>
              {matches.map((location) => (
                <button
                  key={location}
                  type="button"
                  role="option"
                  aria-selected={location === filters.location}
                  className={`flex min-h-11 w-full items-center px-3 text-left text-base font-light focus:outline-none ${
                    location === filters.location ? 'text-[#37352f]' : 'text-[#787774]'
                  }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onChange({ ...filters, location })
                    setOpen(false)
                  }}
                >
                  {location}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
