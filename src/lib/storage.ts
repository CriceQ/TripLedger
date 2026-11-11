/**
 * @file storage.ts — 本地账本与偏好
 * @description
 * 用 localStorage 保存账单、行程名、当前行程、默认币种、结算开关与账单保护缓存。
 * 读路径都对缺失或损坏的 JSON 做空值兜底，避免坏缓存阻断启动。
 * 下面这些 key 已经写进用户设备，不能改名，否则旧数据会读不出来。
 */
import {
  CATEGORIES,
  coerceIncomeCategory,
  CURRENCIES,
  INCOME_CATEGORIES,
  TRANSACTION_TYPES,
  type Expense,
  type TransactionType,
} from '@/types'

const STORAGE_KEY = 'travel-expenses'
const TRIP_NAMES_KEY = 'travel-trip-names'
const CURRENT_TRIP_KEY = 'travel-current-trip'
const DEFAULT_CURRENCY_KEY = 'shilv.defaultCurrency'
const SETTLEMENT_ENABLED_KEY = 'shilv.settlementEnabled'
/** 按键/触感震动；缺 key 默认开启 */
const HAPTICS_ENABLED_KEY = 'haptics_enabled'
/** 足迹明细默认统计图：list 文字 / pie 环形 / line 折线 */
const DEFAULT_CHART_TYPE_KEY = 'shilv.defaultChartType'
/** 行程明细列表排序：消费时间 / 记录时间 */
const EXPENSE_SORT_PREF_KEY = 'expense_sort_pref'
/** 足迹行程封面排序：行程年月 / 创建时间 */
const TRIP_SORT_PREF_KEY = 'trip_sort_pref'
/** 「保护我的账单」本地缓存（权威在云端 users.protectMyExpenses） */
const PROTECT_MY_EXPENSES_KEY = 'shilv.protectMyExpenses'
/** 币种显示：国际代码 / 货币符号；默认 code */
const CURRENCY_DISPLAY_MODE_KEY = 'currency_display_mode'
/** 足迹封面样式：邮票风 / 经典明信片；默认 stamp */
const TRIP_CARD_STYLE_KEY = 'trip_card_style'
/** 全局自定义快捷标签：{ 分类: string[] }；缺 key 用默认兜底 */
const CUSTOM_QUICK_TAGS_KEY = 'custom_quick_tags'
/** 折算用的基准币种（通常为本国货币） */
const BASE_CURRENCY_KEY = 'shilv.baseCurrency'
/** 汇率表：1 外币 = N 基准币；键为外币代码 */
const EXCHANGE_RATES_KEY = 'shilv.exchangeRates'
/** 全局汇率拉取元信息：当日缓存是否仍有效 */
const EXCHANGE_RATES_META_KEY = 'shilv.exchangeRatesMeta'

/** 明细页统计图样式（与 Summary viewMode 一致） */
export type SummaryChartType = 'list' | 'pie' | 'line'

/** 行程明细账单列表排序偏好 */
export type ExpenseSortBy = 'expense' | 'created'

/** 足迹行程封面排序偏好 */
export type TripSortBy = 'tripDate' | 'created'

const EXPENSE_SORT_OPTIONS: readonly ExpenseSortBy[] = ['expense', 'created']
const TRIP_SORT_OPTIONS: readonly TripSortBy[] = ['tripDate', 'created']

/** 币种展示偏好（与 utils/currencyDisplay 一致） */
export type CurrencyDisplayMode = 'code' | 'symbol'

/** 足迹行程卡视觉风格 */
export type TripCardStyle = 'stamp' | 'postcard'

/** 用户自定义快捷标签表（分类 → 标签列表） */
export type CustomQuickTagsMap = Partial<Record<string, string[]>>

const CURRENCY_DISPLAY_MODES: readonly CurrencyDisplayMode[] = ['code', 'symbol']
const TRIP_CARD_STYLES: readonly TripCardStyle[] = ['stamp', 'postcard']

const currencyDisplayListeners = new Set<() => void>()
const tripCardStyleListeners = new Set<() => void>()
const customQuickTagsListeners = new Set<() => void>()
const fxListeners = new Set<() => void>()

/** useSyncExternalStore 要求 getSnapshot 引用稳定 */
const EMPTY_QUICK_TAGS: CustomQuickTagsMap = Object.freeze({})
let cachedQuickTagsRaw: string | null = null
let cachedQuickTags: CustomQuickTagsMap = EMPTY_QUICK_TAGS

/** useSyncExternalStore 要求 getSnapshot 引用稳定；每次 new {} 会白屏死循环 */
const EMPTY_EXCHANGE_RATES: Record<string, number> = Object.freeze({})
const EMPTY_EXCHANGE_RATES_META: { day: string; base: string } = Object.freeze({
  day: '',
  base: '',
})
let cachedExchangeRatesRaw: string | null = null
let cachedExchangeRates: Record<string, number> = EMPTY_EXCHANGE_RATES
let cachedExchangeRatesMetaRaw: string | null = null
let cachedExchangeRatesMeta: { day: string; base: string } = EMPTY_EXCHANGE_RATES_META

function notifyFxListeners() {
  fxListeners.forEach((listener) => listener())
}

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
    (typeof record.category === 'string' &&
      ((CATEGORIES as readonly string[]).includes(record.category) ||
        (INCOME_CATEGORIES as readonly string[]).includes(record.category))) &&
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
  const rawType = String(expense.transactionType ?? '').trim()
  const transactionType: TransactionType = (
    TRANSACTION_TYPES as readonly string[]
  ).includes(rawType)
    ? (rawType as TransactionType)
    : 'expense'
  return {
    ...expense,
    tripName: tripNameFor(expense),
    transactionType,
    category: coerceIncomeCategory(
      String(expense.category ?? ''),
      String(expense.item ?? ''),
      transactionType,
    ),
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
 * @description 全局触感开关。缺 key 或非 `'0'` 视为开启。
 */
export function loadHapticsEnabled(): boolean {
  const raw = localStorage.getItem(HAPTICS_ENABLED_KEY)
  if (raw === null) return true
  return raw !== '0'
}

/**
 * @description 持久化触感开关（`'1'` / `'0'`）。
 */
export function saveHapticsEnabled(enabled: boolean): void {
  localStorage.setItem(HAPTICS_ENABLED_KEY, enabled ? '1' : '0')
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
 * @description 读取行程明细列表排序偏好。非法值回落按消费时间。
 */
export function loadExpenseSortPref(): ExpenseSortBy {
  const raw = localStorage.getItem(EXPENSE_SORT_PREF_KEY)?.trim() ?? ''
  if ((EXPENSE_SORT_OPTIONS as readonly string[]).includes(raw)) {
    return raw as ExpenseSortBy
  }
  return 'expense'
}

/**
 * @description 持久化行程明细列表排序偏好。
 */
export function saveExpenseSortPref(sortBy: ExpenseSortBy): void {
  if (!(EXPENSE_SORT_OPTIONS as readonly string[]).includes(sortBy)) return
  localStorage.setItem(EXPENSE_SORT_PREF_KEY, sortBy)
}

/**
 * @description 读取足迹行程排序偏好。非法值回落按行程年月。
 */
export function loadTripSortPref(): TripSortBy {
  const raw = localStorage.getItem(TRIP_SORT_PREF_KEY)?.trim() ?? ''
  if ((TRIP_SORT_OPTIONS as readonly string[]).includes(raw)) {
    return raw as TripSortBy
  }
  return 'tripDate'
}

/**
 * @description 持久化足迹行程排序偏好。
 */
export function saveTripSortPref(sortBy: TripSortBy): void {
  if (!(TRIP_SORT_OPTIONS as readonly string[]).includes(sortBy)) return
  localStorage.setItem(TRIP_SORT_PREF_KEY, sortBy)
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

/**
 * @description 读取足迹卡片样式。缺省或非法值回落邮票风。
 */
export function loadTripCardStyle(): TripCardStyle {
  const raw = localStorage.getItem(TRIP_CARD_STYLE_KEY)?.trim() ?? ''
  if ((TRIP_CARD_STYLES as readonly string[]).includes(raw)) {
    return raw as TripCardStyle
  }
  return 'stamp'
}

/**
 * @description 持久化足迹卡片样式，并通知订阅方即时刷新。
 */
export function saveTripCardStyle(style: TripCardStyle): void {
  if (!(TRIP_CARD_STYLES as readonly string[]).includes(style)) return
  localStorage.setItem(TRIP_CARD_STYLE_KEY, style)
  tripCardStyleListeners.forEach((listener) => listener())
}

/**
 * @description 订阅足迹卡片样式变化（供 useSyncExternalStore / 全局偏好）。
 */
export function subscribeTripCardStyle(onStoreChange: () => void): () => void {
  tripCardStyleListeners.add(onStoreChange)
  return () => {
    tripCardStyleListeners.delete(onStoreChange)
  }
}

function normalizeQuickTagsMap(raw: unknown): CustomQuickTagsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return EMPTY_QUICK_TAGS
  const out: CustomQuickTagsMap = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const category = key.trim()
    if (!category || !Array.isArray(value)) continue
    const tags = value
      .map((item) => String(item ?? '').trim())
      .filter(Boolean)
    // 去重保序
    out[category] = [...new Set(tags)]
  }
  return Object.keys(out).length > 0 ? out : EMPTY_QUICK_TAGS
}

/**
 * @description 读取用户自定义快捷标签表。缺省 / 损坏时返回稳定空对象。
 */
export function loadCustomQuickTags(): CustomQuickTagsMap {
  const raw = localStorage.getItem(CUSTOM_QUICK_TAGS_KEY)
  if (raw === cachedQuickTagsRaw) return cachedQuickTags
  cachedQuickTagsRaw = raw
  if (!raw) {
    cachedQuickTags = EMPTY_QUICK_TAGS
    return cachedQuickTags
  }
  try {
    cachedQuickTags = normalizeQuickTagsMap(JSON.parse(raw))
  } catch {
    cachedQuickTags = EMPTY_QUICK_TAGS
  }
  return cachedQuickTags
}

/**
 * @description 整表写入自定义快捷标签，并通知订阅方。
 */
export function saveCustomQuickTags(map: CustomQuickTagsMap): void {
  const next = normalizeQuickTagsMap(map)
  if (Object.keys(next).length === 0) {
    localStorage.removeItem(CUSTOM_QUICK_TAGS_KEY)
    cachedQuickTagsRaw = null
    cachedQuickTags = EMPTY_QUICK_TAGS
  } else {
    const serialized = JSON.stringify(next)
    localStorage.setItem(CUSTOM_QUICK_TAGS_KEY, serialized)
    cachedQuickTagsRaw = serialized
    cachedQuickTags = next
  }
  customQuickTagsListeners.forEach((listener) => listener())
}

/**
 * @description 覆盖某一分类的标签列表；传空数组表示该分类无快捷标签。
 */
export function saveCategoryQuickTags(category: string, tags: string[]): void {
  const key = category.trim()
  if (!key) return
  const current = { ...loadCustomQuickTags() }
  const cleaned = [...new Set(tags.map((t) => t.trim()).filter(Boolean))]
  current[key] = cleaned
  saveCustomQuickTags(current)
}

/**
 * @description 订阅自定义快捷标签变化。
 */
export function subscribeCustomQuickTags(onStoreChange: () => void): () => void {
  customQuickTagsListeners.add(onStoreChange)
  return () => {
    customQuickTagsListeners.delete(onStoreChange)
  }
}

/**
 * @description 读取基准币种。未设置时回落默认记账币种。
 */
export function loadBaseCurrency(): string {
  const raw = localStorage.getItem(BASE_CURRENCY_KEY)?.trim() ?? ''
  if ((CURRENCIES as readonly string[]).includes(raw)) return raw
  return loadDefaultCurrency()
}

/**
 * @description 持久化基准币种，并通知折算订阅方。
 */
export function saveBaseCurrency(currency: string): void {
  const next = currency.trim()
  if (!(CURRENCIES as readonly string[]).includes(next)) return
  localStorage.setItem(BASE_CURRENCY_KEY, next)
  notifyFxListeners()
}

/**
 * @description 读取汇率表（1 外币 = N 基准币）。损坏数据回落空对象。
 * 同一 raw 字符串复用同一对象引用，满足 useSyncExternalStore 快照稳定。
 */
export function loadExchangeRates(): Record<string, number> {
  try {
    const raw = localStorage.getItem(EXCHANGE_RATES_KEY)
    if (!raw) {
      cachedExchangeRatesRaw = null
      cachedExchangeRates = EMPTY_EXCHANGE_RATES
      return cachedExchangeRates
    }
    if (raw === cachedExchangeRatesRaw) return cachedExchangeRates
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      cachedExchangeRatesRaw = raw
      cachedExchangeRates = EMPTY_EXCHANGE_RATES
      return cachedExchangeRates
    }
    const out: Record<string, number> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const code = key.trim().toUpperCase()
      const n = typeof value === 'number' ? value : Number(value)
      if (!(CURRENCIES as readonly string[]).includes(code)) continue
      if (!Number.isFinite(n) || n <= 0) continue
      out[code] = n
    }
    cachedExchangeRatesRaw = raw
    cachedExchangeRates = Object.keys(out).length === 0 ? EMPTY_EXCHANGE_RATES : out
    return cachedExchangeRates
  } catch {
    cachedExchangeRatesRaw = null
    cachedExchangeRates = EMPTY_EXCHANGE_RATES
    return cachedExchangeRates
  }
}

/**
 * @description 写入整表汇率并通知订阅方。
 */
export function saveExchangeRates(rates: Record<string, number>): void {
  const cleaned: Record<string, number> = {}
  for (const [key, value] of Object.entries(rates)) {
    const code = key.trim().toUpperCase()
    if (!(CURRENCIES as readonly string[]).includes(code)) continue
    if (!Number.isFinite(value) || value <= 0) continue
    cleaned[code] = value
  }
  const raw = JSON.stringify(cleaned)
  localStorage.setItem(EXCHANGE_RATES_KEY, raw)
  cachedExchangeRatesRaw = raw
  cachedExchangeRates =
    Object.keys(cleaned).length === 0 ? EMPTY_EXCHANGE_RATES : cleaned
  notifyFxListeners()
}

export type ExchangeRatesMeta = {
  /** 拉取成功时的本地日 YYYY-MM-DD */
  day: string
  /** 当时使用的基准币种 */
  base: string
}

/**
 * @description 读取全局汇率缓存元信息（损坏则空；快照引用稳定）。
 */
export function loadExchangeRatesMeta(): ExchangeRatesMeta {
  try {
    const raw = localStorage.getItem(EXCHANGE_RATES_META_KEY)
    if (!raw) {
      cachedExchangeRatesMetaRaw = null
      cachedExchangeRatesMeta = EMPTY_EXCHANGE_RATES_META
      return cachedExchangeRatesMeta
    }
    if (raw === cachedExchangeRatesMetaRaw) return cachedExchangeRatesMeta
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      cachedExchangeRatesMetaRaw = raw
      cachedExchangeRatesMeta = EMPTY_EXCHANGE_RATES_META
      return cachedExchangeRatesMeta
    }
    const obj = parsed as Record<string, unknown>
    const next = {
      day: typeof obj.day === 'string' ? obj.day : '',
      base: typeof obj.base === 'string' ? obj.base.trim().toUpperCase() : '',
    }
    cachedExchangeRatesMetaRaw = raw
    cachedExchangeRatesMeta =
      !next.day && !next.base ? EMPTY_EXCHANGE_RATES_META : next
    return cachedExchangeRatesMeta
  } catch {
    cachedExchangeRatesMetaRaw = null
    cachedExchangeRatesMeta = EMPTY_EXCHANGE_RATES_META
    return cachedExchangeRatesMeta
  }
}

/**
 * @description 写入汇率拉取元信息并通知订阅方。
 */
export function saveExchangeRatesMeta(meta: ExchangeRatesMeta): void {
  const payload = {
    day: meta.day,
    base: meta.base.trim().toUpperCase(),
  }
  const raw = JSON.stringify(payload)
  localStorage.setItem(EXCHANGE_RATES_META_KEY, raw)
  cachedExchangeRatesMetaRaw = raw
  cachedExchangeRatesMeta =
    !payload.day && !payload.base ? EMPTY_EXCHANGE_RATES_META : payload
  notifyFxListeners()
}

/**
 * @description 更新单一外币相对基准的汇率（1 foreign = rate base）。
 */
export function saveExchangeRate(foreignCurrency: string, rate: number): void {
  const code = foreignCurrency.trim().toUpperCase()
  if (!(CURRENCIES as readonly string[]).includes(code)) return
  if (!Number.isFinite(rate) || rate <= 0) return
  const next = { ...loadExchangeRates(), [code]: rate }
  saveExchangeRates(next)
}

/**
 * @description 清除某一外币汇率。
 */
export function clearExchangeRate(foreignCurrency: string): void {
  const code = foreignCurrency.trim().toUpperCase()
  const current = loadExchangeRates()
  if (!(code in current)) return
  const next = { ...current }
  delete next[code]
  saveExchangeRates(next)
}

/**
 * @description 订阅基准币种 / 汇率变化（供 useSyncExternalStore）。
 */
export function subscribeFx(onStoreChange: () => void): () => void {
  fxListeners.add(onStoreChange)
  return () => {
    fxListeners.delete(onStoreChange)
  }
}

/** 仅记住上次登录邮箱；绝不存密码 */
const REMEMBERED_EMAIL_KEY = 'shilv.rememberedEmail'

/**
 * @description 读取上次成功登录留下的邮箱；无则空串。
 */
export function loadRememberedEmail(): string {
  try {
    return (localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? '').trim().toLowerCase()
  } catch {
    return ''
  }
}

/**
 * @description 登录成功后只持久化邮箱（trim + 小写）；空串则删除。
 */
export function saveRememberedEmail(email: string): void {
  const next = String(email ?? '').trim().toLowerCase()
  try {
    if (!next) {
      localStorage.removeItem(REMEMBERED_EMAIL_KEY)
      return
    }
    localStorage.setItem(REMEMBERED_EMAIL_KEY, next)
  } catch {
    /* ignore */
  }
}
