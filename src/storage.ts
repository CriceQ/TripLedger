/**
 * @file storage.ts — 本地账本与偏好
 * @description
 * 用 localStorage 保存账单、行程名、当前行程、默认币种、结算开关与账单保护缓存。
 * 读路径都对缺失或损坏的 JSON 做空值兜底，避免坏缓存阻断启动。
 * 下面这些 key 已经写进用户设备，不能改名，否则旧数据会读不出来。
 */
import { CATEGORIES, CURRENCIES, type Expense } from '@/types'

const STORAGE_KEY = 'travel-expenses'
const TRIP_NAMES_KEY = 'travel-trip-names'
const CURRENT_TRIP_KEY = 'travel-current-trip'
const DEFAULT_CURRENCY_KEY = 'shilv.defaultCurrency'
const SETTLEMENT_ENABLED_KEY = 'shilv.settlementEnabled'
/** 足迹明细默认统计图：list 文字 / pie 环形 / line 折线 */
const DEFAULT_CHART_TYPE_KEY = 'shilv.defaultChartType'
/** 「保护我的账单」本地缓存（权威在云端 users.protectMyExpenses） */
const PROTECT_MY_EXPENSES_KEY = 'shilv.protectMyExpenses'
/** 币种显示：国际代码 / 货币符号；默认 code */
const CURRENCY_DISPLAY_MODE_KEY = 'currency_display_mode'

/** 明细页统计图样式（与 Summary viewMode 一致） */
export type SummaryChartType = 'list' | 'pie' | 'line'

/** 币种展示偏好（与 utils/currencyDisplay 一致） */
export type CurrencyDisplayMode = 'code' | 'symbol'

const CURRENCY_DISPLAY_MODES: readonly CurrencyDisplayMode[] = ['code', 'symbol']

const currencyDisplayListeners = new Set<() => void>()

const SUMMARY_CHART_TYPES: readonly SummaryChartType[] = ['list', 'pie', 'line']

/** 旧记录可能没有 tripName，读取时再补。 */
type StoredExpense = Omit<Expense, 'tripName'> & { tripName?: string }

/**
 * @description 决定一条账单属于哪次行程。已有行程名优先；否则用地点，并能从日期里带上年月，避免同城不同月并成一趟。
 * @param expense 至少包含行程名、地点、日期。行程名可以缺。
 * @returns 去空白后的行程名。地点也空时返回「默认行程」；日期不是 YYYY-MM 开头时只返回地点。
 */
export function tripNameFor(expense: Pick<StoredExpense, 'tripName' | 'location' | 'date'>): string {
  const existing = expense.tripName?.trim() ?? ''
  if (existing) return existing
  const location = expense.location.trim()
  // 连地点都没有时给一个稳定名字，避免空字符串行程在列表里消失。
  if (!location) return '默认行程'
  // 只锚在开头，后面带时间也不影响。Number 去掉月份前导 0，和界面上的「3月」写法一致。
  const match = /^(\d{4})-(\d{2})/.exec(expense.date)
  if (!match) return location
  return `${location}${match[1]}年${Number(match[2])}月`
}

/**
 * @description 运行时校验 localStorage 里解析出的未知值是不是一条可恢复的账单。
 * @param value JSON.parse 的结果，结构不可信。
 * @returns 是否可当作 StoredExpense。类别必须在 CATEGORIES 内，金额必须是有限数字；tripName 可以缺，兼容旧数据。
 */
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
    (record.tripName === undefined || typeof record.tripName === 'string') &&
    (record.metadata === undefined ||
      (typeof record.metadata === 'object' &&
        record.metadata !== null &&
        !Array.isArray(record.metadata)))
  )
}

function withTripName(expense: StoredExpense): Expense {
  return {
    ...expense,
    tripName: tripNameFor(expense),
    // ?? 只补 null/undefined。旧本地账单没有记账人字段，补空串才能满足 Expense 类型；已有的空串保持不动。
    createdById: expense.createdById ?? '',
    createdByName: expense.createdByName ?? '',
    createdByProtectMyExpenses: Boolean(expense.createdByProtectMyExpenses),
    created: expense.created ?? '',
    updated: expense.updated ?? expense.created ?? '',
  }
}

/**
 * @description 从 localStorage 读取全部账单，补齐行程名，并在补齐结果和原值不同时写回。
 * @returns 通过校验的账单。没有缓存、不是数组、或 JSON 损坏时返回空数组。
 */
export function loadExpenses(): Expense[] {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw === null) return []

  try {
    const parsed: unknown = JSON.parse(raw)
    // 根节点不是数组说明缓存被写坏，丢弃而不是抛给界面。
    if (!Array.isArray(parsed)) return []
    const stored = parsed.filter(isExpense)
    const expenses = stored.map(withTripName)
    // 行程名是读的时候推导的。写回去之后下次不必再推导，导出和再次保存看到的也是同一份名字。
    const changed = stored.some((expense, index) => expense.tripName !== expenses[index]?.tripName)
    if (changed) saveExpenses(expenses)
    return expenses
  } catch {
    // 坏 JSON 不能阻断启动。按空账本处理，用户仍可继续记账。
    return []
  }
}

/**
 * @description 整表覆盖写入账单。调用方需传入完整列表，本函数不做合并。
 * @param expenses 要持久化的账单。
 * @returns 无。
 */
export function saveExpenses(expenses: Expense[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses))
}

/**
 * @description 读取用户记过的行程名列表，供选择器回显。
 * @returns 去空白后的非空字符串。缓存缺失、不是数组或 JSON 损坏时返回空数组。
 */
export function loadTripNames(): string[] {
  const raw = localStorage.getItem(TRIP_NAMES_KEY)
  if (raw === null) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((item) => item.trim())
  } catch {
    // 行程名缓存损坏时当作还没有记过，避免设置页崩溃。
    return []
  }
}

/**
 * @description 读取当前选中的行程。
 * @returns 去空白后的行程名；未设置或只有空白时返回 null，方便调用方区分「没有选中」。
 */
export function loadCurrentTrip(): string | null {
  const name = localStorage.getItem(CURRENT_TRIP_KEY)?.trim() ?? ''
  return name || null
}

/**
 * @description 保存或清除当前行程。
 * @param name 行程名。null、undefined 或空白会删掉 key，而不是存一个空串。
 * @returns 无。
 */
export function saveCurrentTrip(name: string | null): void {
  const next = name?.trim() ?? ''
  if (!next) {
    localStorage.removeItem(CURRENT_TRIP_KEY)
    return
  }
  localStorage.setItem(CURRENT_TRIP_KEY, next)
}

/**
 * @description 把行程名记入历史列表。重复名称只保留一份。
 * @param name 行程名。空白则忽略。
 * @returns 无。
 */
export function rememberTripName(name: string): void {
  const next = name.trim()
  if (!next) return
  const names = new Set(loadTripNames())
  names.add(next)
  localStorage.setItem(TRIP_NAMES_KEY, JSON.stringify([...names]))
}

/**
 * @description 一次性把本地行程名交给云端迁移。读出后立即删掉本地 key，避免下次同步再次导入同一批名字。
 * @returns 迁移前的行程名。本来就是空的则返回空数组，且不删 key（key 上没有可迁移内容）。
 */
export function takeLocalTripNamesForMigration(): string[] {
  const names = loadTripNames()
  if (names.length === 0) return []
  localStorage.removeItem(TRIP_NAMES_KEY)
  return names
}

/**
 * @description 生成账单 id。优先用 crypto.randomUUID；老 WebView 没有该 API 时退回时间戳加随机十六进制。
 * @returns 新的账单 id 字符串。
 */
export function createExpenseId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  // toString(16) 形如 "0.ab12…"，slice(2) 去掉 "0."，只留十六进制尾巴，再和毫秒时间戳拼在一起保证唯一。
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

/**
 * @description 读取默认币种。
 * @returns 落在 CURRENCIES 内的代码。未设置或不在白名单（含被改坏的值）时返回 CNY。
 */
export function loadDefaultCurrency(): string {
  const raw = localStorage.getItem(DEFAULT_CURRENCY_KEY)?.trim() ?? ''
  if ((CURRENCIES as readonly string[]).includes(raw)) return raw
  return 'CNY'
}

/**
 * @description 保存默认币种。不在 CURRENCIES 内的值直接忽略，避免写入选择器无法显示的代码。
 * @param currency 币种代码。
 * @returns 无。非法值时不写 localStorage。
 */
export function saveDefaultCurrency(currency: string): void {
  const next = currency.trim()
  if (!(CURRENCIES as readonly string[]).includes(next)) return
  localStorage.setItem(DEFAULT_CURRENCY_KEY, next)
}

/**
 * @description 详情页「行程结算」开关。默认关闭：只有存过 `'1'` 才算打开。
 * @returns 是否显示结算入口。
 */
export function loadSettlementEnabled(): boolean {
  // localStorage 只能存字符串。用 '1'/'0' 而不是 'true'，缺 key 时 !== '1'，自然是关。
  return localStorage.getItem(SETTLEMENT_ENABLED_KEY) === '1'
}

/**
 * @description 持久化结算开关。
 * @param enabled true 写成 `'1'`，false 写成 `'0'`。
 * @returns 无。
 */
export function saveSettlementEnabled(enabled: boolean): void {
  localStorage.setItem(SETTLEMENT_ENABLED_KEY, enabled ? '1' : '0')
}

/**
 * @description 读取足迹明细默认统计图。未设置或非法值时回落文字列表。
 */
export function loadDefaultChartType(): SummaryChartType {
  const raw = localStorage.getItem(DEFAULT_CHART_TYPE_KEY)?.trim() ?? ''
  // 兼容旧草稿若曾写入 bar（折线曾用此名）
  if (raw === 'bar') return 'line'
  if ((SUMMARY_CHART_TYPES as readonly string[]).includes(raw)) {
    return raw as SummaryChartType
  }
  return 'list'
}

/**
 * @description 保存默认统计图样式；非法值忽略。
 */
export function saveDefaultChartType(type: SummaryChartType): void {
  if (!(SUMMARY_CHART_TYPES as readonly string[]).includes(type)) return
  localStorage.setItem(DEFAULT_CHART_TYPE_KEY, type)
}

/**
 * @description 「保护我的账单」本地缓存。默认关闭。
 */
export function loadProtectMyExpenses(): boolean {
  return localStorage.getItem(PROTECT_MY_EXPENSES_KEY) === '1'
}

/**
 * @description 持久化「保护我的账单」本地缓存（云端更新成功后调用）。
 */
export function saveProtectMyExpenses(enabled: boolean): void {
  localStorage.setItem(PROTECT_MY_EXPENSES_KEY, enabled ? '1' : '0')
}

/**
 * @description 读取币种显示偏好。缺省或非法值回落国际代码。
 */
export function loadCurrencyDisplayMode(): CurrencyDisplayMode {
  const raw = localStorage.getItem(CURRENCY_DISPLAY_MODE_KEY)?.trim() ?? ''
  if ((CURRENCY_DISPLAY_MODES as readonly string[]).includes(raw)) {
    return raw as CurrencyDisplayMode
  }
  return 'code'
}

/**
 * @description 持久化币种显示偏好，并通知订阅方即时刷新。
 */
export function saveCurrencyDisplayMode(mode: CurrencyDisplayMode): void {
  if (!(CURRENCY_DISPLAY_MODES as readonly string[]).includes(mode)) return
  localStorage.setItem(CURRENCY_DISPLAY_MODE_KEY, mode)
  currencyDisplayListeners.forEach((listener) => listener())
}

/**
 * @description 订阅币种显示偏好变化（供 useSyncExternalStore）。
 */
export function subscribeCurrencyDisplayMode(onStoreChange: () => void): () => void {
  currencyDisplayListeners.add(onStoreChange)
  return () => {
    currencyDisplayListeners.delete(onStoreChange)
  }
}
