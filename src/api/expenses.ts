/**
 * @file 账单（expenses）PocketBase CRUD
 * @description
 * 所有读写必须带 space 过滤，防止跨账本串数据。
 * expand createdBy 用于列表展示记账人；expand 失败时用 authStore 姓名兜底。
 */
import type { RecordModel } from 'pocketbase'
import type { Expense, TransactionType } from '@/types'
import { coerceIncomeCategory, TRANSACTION_TYPES } from '@/types'
import { pb } from '@/api/pocketbase'
import {
  appendExpenseLog,
  diffExpenseChanges,
} from '@/api/expenseLogs'
import { parseExpenseMetadata } from '@/lib/expenseMetadata'
import { rangeThisMonth } from '@/utils/dailyLedger'

/** 新建/编辑表单提交体：不含服务端生成的 id / 创建人 / 时间戳字段 */
export type ExpenseDraft = Omit<
  Expense,
  | 'id'
  | 'createdById'
  | 'createdByName'
  | 'createdByProtectMyExpenses'
  | 'created'
  | 'updated'
  | 'isPending'
>

/**
 * @description
 * 从记录或 expand 解析记账人。PB 可能返回 relation id 字符串或 expand 对象，
 * 多路径取值是为了兼容不同 SDK/fields 裁剪结果。
 * @param record expenses 原始记录
 * @returns 用户 id、展示名、以及是否开启「保护我的账单」
 */
function createdByMeta(record: RecordModel): {
  id: string
  name: string
  protectMyExpenses: boolean
} {
  const expanded = record.expand?.createdBy as RecordModel | undefined
  const raw = record.createdBy
  const id =
    (typeof expanded === 'object' && expanded ? String(expanded.id ?? '') : '') ||
    (typeof raw === 'string' ? raw : '') ||
    (typeof raw === 'object' && raw && 'id' in raw ? String((raw as { id: string }).id) : '')
  const name =
    String(expanded?.name ?? '').trim() ||
    String(expanded?.email ?? '')
      .split('@')[0]
      ?.trim() ||
    ''
  return {
    id: id.trim(),
    name,
    protectMyExpenses: Boolean(expanded?.protectMyExpenses),
  }
}

/**
 * @description 将 PB Record 映射为前端 Expense；非法分类回落「其他」，金额 NaN 当 0
 * @param record PocketBase expenses 记录
 * @returns 应用层账单对象
 */
/** @description 解析 transactionType；非法 / 空 → expense */
export function normalizeTransactionType(raw: unknown): TransactionType {
  const value = String(raw ?? '').trim()
  return (TRANSACTION_TYPES as readonly string[]).includes(value)
    ? (value as TransactionType)
    : 'expense'
}

export function toExpense(record: RecordModel): Expense {
  const rawCategory = String(record.category ?? '')
  const item = String(record.item ?? '')
  const transactionType = normalizeTransactionType(record.transactionType)
  const createdBy = createdByMeta(record)
  return {
    id: record.id,
    date: String(record.date ?? ''),
    time: String(record.time ?? ''),
    location: String(record.location ?? ''),
    tripName: String(record.tripName ?? ''),
    // 历史数据或脏写入可能不在白名单内，统一归「其他」避免 UI 崩溃
    category: coerceIncomeCategory(rawCategory, item, transactionType),
    item,
    amount: Number(record.amount) || 0,
    currency: String(record.currency ?? 'CNY'),
    paymentMethod: String(record.paymentMethod ?? ''),
    receipt: String(record.receipt ?? ''),
    note: String(record.note ?? ''),
    transactionType,
    metadata: (() => {
      const parsed = parseExpenseMetadata(record.metadata)
      return Object.keys(parsed).length > 0 ? parsed : undefined
    })(),
    createdById: createdBy.id,
    createdByName: createdBy.name,
    createdByProtectMyExpenses: createdBy.protectMyExpenses,
    created: String(record.created ?? '').trim(),
    updated: String(record.updated ?? record.created ?? '').trim(),
  }
}

/**
 * @description 组装写入 payload；仅在创建时附带 createdBy，避免更新误改归属
 * @param draft 表单草稿
 * @param spaceId 所属账本
 * @param createdById 可选，创建人 user id
 * @returns 可直接交给 PB create/update 的字段对象
 */
function toPayload(draft: ExpenseDraft, spaceId: string, createdById?: string) {
  const payload: Record<string, unknown> = {
    date: draft.date,
    time: draft.time,
    location: draft.location,
    tripName: draft.tripName,
    category: draft.category,
    item: draft.item,
    amount: draft.amount,
    currency: draft.currency,
    paymentMethod: draft.paymentMethod,
    receipt: draft.receipt,
    note: draft.note,
    transactionType: normalizeTransactionType(draft.transactionType),
    space: spaceId,
  }
  // 有专属字段才写入；无则显式 null，更新时清掉旧分类残留
  if (draft.metadata && Object.keys(draft.metadata).length > 0) {
    payload.metadata = draft.metadata
  } else {
    payload.metadata = null
  }
  if (createdById) {
    payload.createdBy = createdById
  }
  return payload
}

/** 日常流水默认每页条数（微信式跨月瀑布：单次 30 条） */
export const EXPENSE_PAGE_SIZE = 30

/** 列表 expand / fields：与全量拉取保持一致，避免分页页与缓存字段不一致 */
const EXPENSE_LIST_EXPAND = 'createdBy'
const EXPENSE_LIST_FIELDS =
  '*,expand.createdBy.id,expand.createdBy.name,expand.createdBy.email,expand.createdBy.protectMyExpenses'

export type FetchExpensesPageOpts = {
  /** 1-based 页码 */
  page: number
  /** 每页条数；默认 EXPENSE_PAGE_SIZE，调用方应限制在 20–30 */
  perPage?: number
  /** 含当日：YYYY-MM-DD */
  dateStart?: string
  /** 含当日：YYYY-MM-DD */
  dateEnd?: string
  /** 仅支出 / 仅收入；不传则不限 */
  transactionType?: TransactionType
  /** 精确分类名；不传则不限 */
  category?: string
  /**
   * PocketBase sort 串；默认按日期时间倒序。
   * 排行榜用 `-amount,-date`。
   */
  sort?: string
  requestKey?: string | null
}

export type ExpensesPageResult = {
  items: Expense[]
  page: number
  perPage: number
  totalItems: number
  totalPages: number
}

/**
 * @description 组装 expenses 过滤表达式（space 必选；日期/收支/分类可选）
 */
function buildExpenseFilter(
  spaceId: string,
  opts?: {
    dateStart?: string
    dateEnd?: string
    transactionType?: TransactionType
    category?: string
    since?: string
  },
): string {
  const parts = [`space = "${spaceId}"`]
  const since = String(opts?.since ?? '').trim()
  const dateStart = String(opts?.dateStart ?? '').trim()
  const dateEnd = String(opts?.dateEnd ?? '').trim()
  if (since) {
    parts.push(`date >= "${since}"`)
  } else {
    if (dateStart) parts.push(`date >= "${dateStart}"`)
    if (dateEnd) parts.push(`date <= "${dateEnd}"`)
  }
  if (opts?.transactionType === 'expense' || opts?.transactionType === 'income') {
    parts.push(`transactionType = "${opts.transactionType}"`)
  }
  const category = String(opts?.category ?? '').trim()
  if (category) {
    parts.push(`category = "${category.replace(/"/g, '\\"')}"`)
  }
  return parts.join(' && ')
}

/**
 * @description 仅取区间笔数（getList pageSize=1 读 totalItems），不拉明细。
 * 供统计卡「共 X 笔」在服务端 count 缺失时兜底。
 */
export async function countExpensesInRange(
  spaceId: string,
  opts: {
    dateStart: string
    dateEnd: string
    transactionType?: TransactionType
    requestKey?: string | null
  },
): Promise<number> {
  const id = spaceId.trim()
  if (!id || !opts.dateStart || !opts.dateEnd) return 0
  const filter = buildExpenseFilter(id, {
    dateStart: opts.dateStart,
    dateEnd: opts.dateEnd,
    transactionType: opts.transactionType,
  })
  const result = await pb.collection('expenses').getList(1, 1, {
    filter,
    fields: 'id',
    requestKey:
      opts.requestKey ??
      `expenses:count:${id}:${opts.dateStart}:${opts.dateEnd}:${opts.transactionType ?? 'all'}`,
  })
  return Math.max(0, Math.floor(Number(result.totalItems) || 0))
}

/**
 * @description
 * 按页拉取账单（PocketBase getList）。日常流水禁止用 getFullList 拉整本账本。
 * @returns 当前页 items + 分页元数据（totalItems / totalPages）
 */
export async function fetchExpensesPage(
  spaceId: string,
  opts: FetchExpensesPageOpts,
): Promise<ExpensesPageResult> {
  const id = spaceId.trim()
  const page = Math.max(1, Math.floor(opts.page) || 1)
  // 硬夹在 20–30，防止误传过大 perPage 打穿服务端
  const rawPer = Math.floor(opts.perPage ?? EXPENSE_PAGE_SIZE) || EXPENSE_PAGE_SIZE
  const perPage = Math.min(30, Math.max(20, rawPer))
  if (!id) {
    return { items: [], page, perPage, totalItems: 0, totalPages: 0 }
  }
  const filter = buildExpenseFilter(id, {
    dateStart: opts.dateStart,
    dateEnd: opts.dateEnd,
    transactionType: opts.transactionType,
    category: opts.category,
  })
  const sort = String(opts.sort ?? '-date,-time').trim() || '-date,-time'
  const result = await pb.collection('expenses').getList(page, perPage, {
    filter,
    sort,
    expand: EXPENSE_LIST_EXPAND,
    fields: EXPENSE_LIST_FIELDS,
    requestKey:
      opts && 'requestKey' in opts
        ? opts.requestKey
        : `expenses:page:${id}:${page}:${perPage}:${sort}`,
  })
  return {
    items: result.items.map(toExpense),
    page: result.page,
    perPage: result.perPage,
    totalItems: result.totalItems,
    totalPages: result.totalPages,
  }
}

/**
 * @description
 * 按日期闭区间拉取账单（仍用 getFullList，但 filter 限定区间，禁止无日期整本拉取）。
 * 供统计 Tab / 导出当月使用；日常流水列表请用 fetchExpensesPage。
 */
export async function fetchExpensesInRange(
  spaceId: string,
  opts: {
    dateStart: string
    dateEnd: string
    transactionType?: TransactionType
    category?: string
    requestKey?: string | null
  },
): Promise<Expense[]> {
  const id = spaceId.trim()
  const dateStart = String(opts.dateStart ?? '').trim()
  const dateEnd = String(opts.dateEnd ?? '').trim()
  if (!id || !dateStart || !dateEnd) return []
  const filter = buildExpenseFilter(id, {
    dateStart,
    dateEnd,
    transactionType: opts.transactionType,
    category: opts.category,
  })
  const records = await pb.collection('expenses').getFullList({
    filter,
    sort: '-date,-time',
    batch: 100,
    expand: EXPENSE_LIST_EXPAND,
    fields: EXPENSE_LIST_FIELDS,
    requestKey:
      opts && 'requestKey' in opts
        ? opts.requestKey
        : `expenses:range:${id}:${dateStart}:${dateEnd}`,
  })
  return records.map(toExpense)
}

/**
 * @description
 * 拉取某账本全部账单。使用 getFullList + batch:100，避免一次性超大响应在移动 WebView 上 OOM；
 * requestKey 按 space 隔离，减少并发切换账本时的串结果。
 *
 * **严禁**用于日常账本（daily）的刷新/补传/会话同步——日常必须走
 * `fetchExpensesPage` / `fetchExpensesInRange` / `fetchExpensesForSpaceSync`。
 *
 * @param spaceId 账本 id；空则直接返回 []（防未选账本误拉全库）
 * @param opts.requestKey 传 `null` 关闭 autoCancel（下拉刷新用）
 * @returns 按日期/时间倒序的 Expense 列表
 * @throws PB 网络或权限错误（调用方需结合 isRequestAborted 处理）
 */
export async function fetchExpenses(
  spaceId: string,
  opts?: { requestKey?: string | null; since?: string },
): Promise<Expense[]> {
  const id = spaceId.trim()
  if (!id) return []
  const since = String(opts?.since ?? '').trim()
  // since 为 YYYY-MM-DD：仅拉该日起账单，跨账本统计减流量
  const filter = buildExpenseFilter(id, { since: since || undefined })
  // 分页批量拉取，比单次巨型 getFullList 在手机 WebView 上更稳
  const records = await pb.collection('expenses').getFullList({
    filter,
    sort: '-date,-time',
    // 每批 100 条：兼顾请求次数与单包体积
    batch: 100,
    expand: EXPENSE_LIST_EXPAND,
    fields: EXPENSE_LIST_FIELDS,
    requestKey: opts && 'requestKey' in opts ? opts.requestKey : `expenses:${id}`,
  })
  return records.map(toExpense)
}

/**
 * @description
 * 会话/补传/下拉刷新用的「同步拉取」门面：
 * - daily → 仅拉当月（禁止整本 getFullList；供记账页底部条与全局缓存同源）
 * - travel → `fetchExpenses` 整本
 * 流水列表仍走分页；本门面绝不可再返回空数组盖掉已合并缓存。
 */
export async function fetchExpensesForSpaceSync(
  spaceId: string,
  spaceType: string | null | undefined,
  opts?: { requestKey?: string | null },
): Promise<Expense[]> {
  if (String(spaceType ?? '').trim() === 'daily') {
    const month = rangeThisMonth()
    return fetchExpensesInRange(spaceId, {
      dateStart: month.start,
      dateEnd: month.end,
      requestKey:
        opts && 'requestKey' in opts
          ? opts.requestKey
          : `expenses:daily-month:${spaceId.trim()}:${month.start}`,
    })
  }
  return fetchExpenses(spaceId, opts)
}

/**
 * @description 创建账单；expand 未带回姓名时，若创建人是自己则用 authStore.name 补齐展示
 * @param draft 表单草稿
 * @param spaceId 账本 id
 * @returns 新建后的 Expense（含 id）
 * @throws PB create 失败（规则/校验/网络）
 */
export async function createExpense(draft: ExpenseDraft, spaceId: string): Promise<Expense> {
  const userId = String(pb.authStore.record?.id ?? '').trim()
  const record = await pb.collection('expenses').create(toPayload(draft, spaceId, userId || undefined), {
    expand: 'createdBy',
  })
  const expense = toExpense(record)
  // 审计：创建成功后写 create 日志（失败不阻断主流程）
  void appendExpenseLog({ expenseId: expense.id, action: 'create', details: {} })
  // 部分环境 expand 权限导致 name 为空，列表会显示空白记账人——仅对自己做本地兜底
  let next = expense
  if (!next.createdByName && userId && next.createdById === userId) {
    const selfName = String(pb.authStore.record?.name ?? '').trim()
    if (selfName) next = { ...next, createdByName: selfName }
  }
  // create 时 expand 偶发缺字段：自己的保护开关用 authStore 兜底
  if (userId && next.createdById === userId) {
    const selfProtect = Boolean(pb.authStore.record?.protectMyExpenses)
    if (next.createdByProtectMyExpenses !== selfProtect) {
      next = { ...next, createdByProtectMyExpenses: selfProtect }
    }
  }
  return next
}

/**
 * @description 更新已有账单；不改 createdBy，只改业务字段与 space 绑定
 * @param id expenses 记录 id
 * @param draft 最新草稿
 * @param spaceId 账本 id（写入 space 字段，保持归属一致）
 * @returns 更新后的 Expense
 * @throws PB update 失败
 */
export async function updateExpense(
  id: string,
  draft: ExpenseDraft,
  spaceId: string,
): Promise<Expense> {
  // 先读旧值做字段级 diff，再 update；读失败仍允许更新，只是可能没有审计
  let before: RecordModel | null = null
  try {
    before = await pb.collection('expenses').getOne(id)
  } catch {
    before = null
  }
  const record = await pb.collection('expenses').update(id, toPayload(draft, spaceId), {
    expand: 'createdBy',
  })
  if (before) {
    const details = diffExpenseChanges(before, draft)
    if (details) {
      void appendExpenseLog({ expenseId: id, action: 'update', details })
    }
  }
  return toExpense(record)
}

/**
 * @description 删除单条账单（硬删）；调用方需已做确认弹窗
 * @param id expenses 记录 id
 * @throws PB delete 失败
 */
export async function deleteExpense(id: string): Promise<void> {
  await pb.collection('expenses').delete(id)
}
