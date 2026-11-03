import { CATEGORIES, CURRENCIES, type Expense } from './types'

const STORAGE_KEY = 'travel-expenses'
const TRIP_NAMES_KEY = 'travel-trip-names'
const CURRENT_TRIP_KEY = 'travel-current-trip'
const DEFAULT_CURRENCY_KEY = 'shilv.defaultCurrency'
const SETTLEMENT_ENABLED_KEY = 'shilv.settlementEnabled'

type StoredExpense = Omit<Expense, 'tripName'> & { tripName?: string }

export function tripNameFor(expense: Pick<StoredExpense, 'tripName' | 'location' | 'date'>): string {
  const existing = expense.tripName?.trim() ?? ''
  if (existing) return existing
  const location = expense.location.trim()
  if (!location) return '默认行程'
  const match = /^(\d{4})-(\d{2})/.exec(expense.date)
  if (!match) return location
  return `${location}${match[1]}年${Number(match[2])}月`
}

export function isExpense(value: unknown): value is StoredExpense {
  if (typeof value !== 'object' || value === null) return false

  const record = value as Record<string, unknown>

  return (
    typeof record.id === 'string' &&
    typeof record.date === 'string' &&
    typeof record.time === 'string' &&
    typeof record.location === 'string' &&
    typeof record.category === 'string' &&
    (CATEGORIES as readonly string[]).includes(record.category) &&
    typeof record.item === 'string' &&
    typeof record.amount === 'number' &&
    Number.isFinite(record.amount) &&
    typeof record.currency === 'string' &&
    typeof record.paymentMethod === 'string' &&
    typeof record.receipt === 'string' &&
    typeof record.note === 'string' &&
    (record.tripName === undefined || typeof record.tripName === 'string')
  )
}

function withTripName(expense: StoredExpense): Expense {
  return {
    ...expense,
    tripName: tripNameFor(expense),
    createdById: expense.createdById ?? '',
    createdByName: expense.createdByName ?? '',
    created: expense.created ?? '',
  }
}

export function loadExpenses(): Expense[] {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw === null) return []

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const stored = parsed.filter(isExpense)
    const expenses = stored.map(withTripName)
    const changed = stored.some((expense, index) => expense.tripName !== expenses[index]?.tripName)
    if (changed) saveExpenses(expenses)
    return expenses
  } catch {
    return []
  }
}

export function saveExpenses(expenses: Expense[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses))
}

export function loadTripNames(): string[] {
  const raw = localStorage.getItem(TRIP_NAMES_KEY)
  if (raw === null) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((item) => item.trim())
  } catch {
    return []
  }
}

export function loadCurrentTrip(): string | null {
  const name = localStorage.getItem(CURRENT_TRIP_KEY)?.trim() ?? ''
  return name || null
}

export function saveCurrentTrip(name: string | null): void {
  const next = name?.trim() ?? ''
  if (!next) {
    localStorage.removeItem(CURRENT_TRIP_KEY)
    return
  }
  localStorage.setItem(CURRENT_TRIP_KEY, next)
}

export function rememberTripName(name: string): void {
  const next = name.trim()
  if (!next) return
  const names = new Set(loadTripNames())
  names.add(next)
  localStorage.setItem(TRIP_NAMES_KEY, JSON.stringify([...names]))
}

/** One-shot local → cloud migration helper. */
export function takeLocalTripNamesForMigration(): string[] {
  const names = loadTripNames()
  if (names.length === 0) return []
  localStorage.removeItem(TRIP_NAMES_KEY)
  return names
}

export function createExpenseId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function loadDefaultCurrency(): string {
  const raw = localStorage.getItem(DEFAULT_CURRENCY_KEY)?.trim() ?? ''
  if ((CURRENCIES as readonly string[]).includes(raw)) return raw
  return 'CNY'
}

export function saveDefaultCurrency(currency: string): void {
  const next = currency.trim()
  if (!(CURRENCIES as readonly string[]).includes(next)) return
  localStorage.setItem(DEFAULT_CURRENCY_KEY, next)
}

/** Trip settlement button on detail page — off by default. */
export function loadSettlementEnabled(): boolean {
  return localStorage.getItem(SETTLEMENT_ENABLED_KEY) === '1'
}

export function saveSettlementEnabled(enabled: boolean): void {
  localStorage.setItem(SETTLEMENT_ENABLED_KEY, enabled ? '1' : '0')
}
