// size-exempt: 草稿池生命周期+复制种子+提交校验一体，强相关不可拆
/**
 * @file 记账 / 编辑账单表单
 * @description
 * 金额在表单内保持字符串，避免受控输入把正在输入的小数点截成 Number。
 * 新建模式使用「全局草稿池」：全部分类专属字段平铺共存，切换分类只改 UI。
 * 防抖 500ms 落盘；卸载/切后台立即冲洗，避免改时间后切 Tab 丢失。
 * 编辑模式不走草稿。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { pb } from '@/api/pocketbase'
import { loadDefaultCurrency } from '@/lib/storage'
import {
  expenseProtectedToast,
  expenseProtectVerifyFailToast,
  resolveExpenseProtectedLive,
} from '@/lib/expenseProtection'
import type { Category, Expense, TransactionType } from '@/types'
import { CATEGORIES } from '@/types'
import { showToast } from '@/components/ui/Toast'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useCurrentSpace } from '@/hooks/useCurrentSpace'
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'
import CenterModal from '@/components/ui/CenterModal'
import ExpenseFormFields from '@/components/business/expense/ExpenseFormFields'
import {
  clearExpenseDraft,
  isExpenseDraftMeaningful,
  loadExpenseDraft,
  loadLastCategory,
  saveExpenseDraft,
  saveLastCategory,
} from '@/components/business/expense/expenseDraftStorage'
import {
  datesFor,
  defaultDateForTrip,
  draftPoolAsMetadata,
  EMPTY_POOL_FIELDS,
  formatPrimaryAmount,
  inferCategoryFromPool,
  nowLocalTime,
  poolFieldsFromMetadata,
  preservedReceipt,
  todayLocal,
  type DraftTimeBaseline,
  type ExpenseDraft,
  type FormDraft,
} from './expenseFormHelpers'
import {
  categoriesForTransaction,
  composeItemFromMetadata,
  metadataForCategory,
  usesCategoryExtraFields,
  validateCategoryTitle,
} from '@/lib/expenseMetadata'
import {
  applyCopySeedToDraft,
  type ExpenseCopySeed,
} from '@/components/business/expense/expenseCopySeed'

function clampCategoryForTrip(
  category: string,
  tripName: string,
  transactionType: TransactionType = 'expense',
): Category {
  const allowed = categoriesForTransaction(tripName, transactionType)
  if ((allowed as readonly string[]).includes(category)) {
    return category as Category
  }
  return (allowed[0] ?? (transactionType === 'income' ? '其他' : '餐饮')) as Category
}

type TripChoice = {
  name: string
  dates: string[]
}

type TripOverview = {
  name: string
  count: number
  totals: { currency: string; amount: number }[]
  dailyBalance?: {
    currency: string
    income: number
    expense: number
    balance: number
  }
}

type ExpenseFormProps = {
  /** 编辑模式传入已有账单；缺省则为新建。 */
  initial?: Expense
  /**
   * 从行程明细带入的默认分类。
   * 有草稿时只覆盖 category，金额/备注等其它字段保留；无草稿时作为初始分类。
   */
  preferredCategory?: Category
  /** 明细「+ 支出 / + 收入」预选收支；旅行账本忽略 */
  preferredTransactionType?: TransactionType
  trips: TripChoice[]
  /** 全局当前行程；新建时用于锁定 tripName。 */
  currentTrip: string | null
  /**
   * 明细「复制为新账单」带回的种子；新建模式消费后调用 onCopySeedConsumed。
   */
  copySeed?: ExpenseCopySeed | null
  /** 种子已写入表单后清空上层状态，避免重复回填。 */
  onCopySeedConsumed?: () => void
  /** 记账页底部迷你行程汇总条（笔数 + 分币种合计）。 */
  tripOverview?: TripOverview | null
  /**
   * 记账 Tab：中间滚动 + 底栏文档流操作区；
   * 列表内编辑则走文档流布局（fillHeight=false）。
   */
  fillHeight?: boolean
  /** 软键盘弹起时隐藏底栏操作区，避免挡住日期/备注等字段。 */
  isKeyboardOpen?: boolean
  /** 点击「本次行程已记」跳到该行程足迹详情。 */
  onNavigateToTripDetail?: (tripName: string) => void
  /**
   * 校验通过后的草稿回调。
   * 返回 false 表示未收下（如未选账本），表单与本地草稿都保留。
   */
  onSubmit: (draft: ExpenseDraft) => void | boolean | Promise<void | boolean>
}

function emptyCreateDraft(trips: TripChoice[], tripName: string): FormDraft {
  return {
    date: defaultDateForTrip(datesFor(trips, tripName), todayLocal()),
    time: nowLocalTime(),
    location: '',
    tripName,
    // 无草稿时：记忆分类 → 新用户默认「餐饮」
    category: loadLastCategory(),
    item: '',
    amount: '',
    currency: loadDefaultCurrency(),
    paymentMethod: '',
    receipt: '',
    note: '',
    transactionType: 'expense',
    ...EMPTY_POOL_FIELDS,
  }
}

function formDraftFromExpense(expense: Expense, tripName: string): FormDraft {
  return {
    date: expense.date,
    time: expense.time ?? '',
    location: expense.location ?? '',
    tripName,
    category: expense.category,
    item: expense.item ?? '',
    amount: String(expense.amount),
    currency: expense.currency ?? loadDefaultCurrency(),
    paymentMethod: expense.paymentMethod ?? '',
    receipt: preservedReceipt(expense),
    note: expense.note ?? '',
    transactionType: expense.transactionType === 'income' ? 'income' : 'expense',
    ...poolFieldsFromMetadata(expense.metadata),
  }
}

/**
 * @description 记账/编辑表单：金额+类别+明细字段，校验后通过 onSubmit 交出草稿。
 */
export default function ExpenseForm({
  initial,
  preferredCategory,
  preferredTransactionType,
  trips,
  currentTrip,
  copySeed = null,
  onCopySeedConsumed,
  tripOverview,
  fillHeight = false,
  isKeyboardOpen = false,
  onNavigateToTripDetail,
  onSubmit,
}: ExpenseFormProps) {
  const { currentSpace } = useCurrentSpace()
  const spaceType = currentSpace?.spaceType === 'daily' ? 'daily' : 'travel'
  const startingTrip = initial?.tripName.trim() || currentTrip?.trim() || ''
  /** 同步恢复标记：首屏就要正确 category，避免下划线从默认位滑过来 */
  const pendingRestoreToastRef = useRef(false)
  const pendingCopyToastRef = useRef(false)
  const onCopySeedConsumedRef = useRef(onCopySeedConsumed)
  onCopySeedConsumedRef.current = onCopySeedConsumed
  const [draft, setDraft] = useState<FormDraft>(() => {
    if (initial) return formDraftFromExpense(initial, startingTrip)
    // 复制种子优先于本地草稿，避免旧草稿盖住用户刚选的账单
    if (copySeed) {
      pendingCopyToastRef.current = true
      const base = emptyCreateDraft(trips, startingTrip)
      const clock = { date: todayLocal(), time: nowLocalTime() }
      return applyCopySeedToDraft(base, copySeed, clock, (cat, trip) =>
        clampCategoryForTrip(cat, trip, 'expense'),
      )
    }
    const seedTx: TransactionType =
      spaceType === 'daily' && preferredTransactionType === 'income'
        ? 'income'
        : 'expense'
    const preferred =
      preferredCategory &&
      (
        categoriesForTransaction(startingTrip, seedTx) as readonly string[]
      ).includes(preferredCategory)
        ? preferredCategory
        : null
    const saved = loadExpenseDraft()
    // 从明细「+ 收入/支出」进入时，不让旧草稿盖住预选收支
    if (
      saved &&
      isExpenseDraftMeaningful(saved) &&
      preferredTransactionType == null
    ) {
      pendingRestoreToastRef.current = true
      const trip = currentTrip?.trim() || saved.tripName.trim() || startingTrip
      const tx: TransactionType =
        spaceType === 'daily' && saved.transactionType === 'income'
          ? 'income'
          : 'expense'
      const category = clampCategoryForTrip(
        preferred ?? inferCategoryFromPool(saved),
        trip || saved.tripName,
        tx,
      )
      return {
        ...saved,
        tripName: trip || saved.tripName,
        time: saved.time,
        category,
        transactionType: tx,
        receipt: '',
      }
    }
    const base = emptyCreateDraft(trips, startingTrip)
    const category = clampCategoryForTrip(
      preferred ?? (seedTx === 'income' ? '工资' : base.category),
      startingTrip,
      seedTx,
    )
    return { ...base, category, transactionType: seedTx }
  })
  /** 首屏已同步读完草稿/默认分类，可直接落盘 */
  const [draftReady] = useState(true)
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  /** 空表挂载时的日期/时间，用于判断「只改了时间」也要落盘 */
  const baselineRef = useRef<DraftTimeBaseline>({
    date: draft.date,
    time: draft.time,
  })
  const draftRef = useRef(draft)
  draftRef.current = draft
  const draftReadyRef = useRef(draftReady)
  draftReadyRef.current = draftReady

  const dirty = useMemo(
    () => !initial && isExpenseDraftMeaningful(draft, baselineRef.current),
    [draft, initial],
  )

  // 挂载后弹恢复提示（状态已在 useState 同步回填）
  useEffect(() => {
    if (pendingRestoreToastRef.current) {
      pendingRestoreToastRef.current = false
      showToast('已恢复上次未完成的草稿')
    }
  }, [])

  // 复制种子：首屏已回填则清草稿并通知上层；若种子晚到再补一次
  useEffect(() => {
    if (initial || !copySeed) return
    if (pendingCopyToastRef.current) {
      pendingCopyToastRef.current = false
      clearExpenseDraft()
      saveLastCategory(clampCategoryForTrip(copySeed.category, startingTrip))
      showToast('已填入复制内容')
      onCopySeedConsumedRef.current?.()
      return
    }
    const clock = { date: todayLocal(), time: nowLocalTime() }
    baselineRef.current = clock
    setDraft((current) =>
      applyCopySeedToDraft(current, copySeed, clock, clampCategoryForTrip),
    )
    clearExpenseDraft()
    saveLastCategory(clampCategoryForTrip(copySeed.category, startingTrip))
    showToast('已填入复制内容')
    onCopySeedConsumedRef.current?.()
  }, [copySeed, initial, startingTrip])

  // 旅行账本强制支出：切回旅行场景时压掉收入
  useEffect(() => {
    if (spaceType !== 'travel') return
    setDraft((current) => {
      if (current.transactionType === 'expense') return current
      const category = clampCategoryForTrip(
        current.category,
        current.tripName,
        'expense',
      )
      return { ...current, transactionType: 'expense', category }
    })
  }, [spaceType])

  /**
   * 仅同步行程名：用户可能已填金额/类别，切换全局行程时不能整表重置。
   * 编辑模式（有 initial）完全跳过；草稿随 tripName 一起防抖落盘。
   */
  useEffect(() => {
    if (initial) return
    const next = currentTrip?.trim() || ''
    if (!next) return
    setDraft((current) => {
      const tx =
        current.transactionType === 'income' ? 'income' : 'expense'
      const category = clampCategoryForTrip(current.category, next, tx)
      if (current.tripName === next && current.category === category) return current
      return { ...current, tripName: next, category }
    })
  }, [currentTrip, initial])

  // 防抖 500ms 静默保存完整草稿池
  useEffect(() => {
    if (initial || !draftReady) return
    const timer = window.setTimeout(() => {
      saveExpenseDraft(draft, baselineRef.current)
    }, 500)
    return () => window.clearTimeout(timer)
  }, [draft, draftReady, initial])

  // 卸载 / 切后台：立即冲洗，避免 500ms 内切 Tab 丢时间
  useEffect(() => {
    if (initial) return

    function flush() {
      if (!draftReadyRef.current) return
      saveExpenseDraft(draftRef.current, baselineRef.current)
    }

    function onVisibility() {
      if (document.visibilityState === 'hidden') flush()
    }

    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      flush()
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [initial])

  function update(field: keyof FormDraft, value: string) {
    setDraft((current) => {
      // 切换分类：收入标签每次点击都写入说明（奖金→红包要覆盖，不能卡在旧值）
      if (field === 'category') {
        const next = value as Category
        if ((CATEGORIES as readonly string[]).includes(next)) {
          saveLastCategory(next)
        }
        if (current.transactionType === 'income') {
          if (next === '其他') {
            const prevAuto =
              current.item.trim() !== '' &&
              current.item.trim() === current.category
            return {
              ...current,
              category: next,
              item: prevAuto ? '' : current.item,
            }
          }
          return { ...current, category: next, item: next }
        }
        return { ...current, category: next }
      }
      // 切收支：落到对应栏默认分类（避免「其他」两边共用导致看起来没切）
      if (field === 'transactionType') {
        const tx: TransactionType = value === 'income' ? 'income' : 'expense'
        if (spaceType !== 'daily') {
          return {
            ...current,
            transactionType: 'expense',
            category: clampCategoryForTrip(
              loadLastCategory(),
              current.tripName,
              'expense',
            ),
            paymentMethod: current.paymentMethod,
          }
        }
        const seed =
          tx === 'income' ? '工资' : loadLastCategory() || '餐饮'
        const category = clampCategoryForTrip(seed, current.tripName, tx)
        return {
          ...current,
          transactionType: tx,
          category,
          // 收入：分类名写入说明，并清空支付方式
          item: tx === 'income' ? category : current.item,
          paymentMethod: tx === 'income' ? '' : current.paymentMethod,
        }
      }
      return { ...current, [field]: value }
    })
  }

  function resetCreateForm() {
    const trip = currentTrip?.trim() || draft.tripName.trim() || ''
    const next = emptyCreateDraft(trips, trip)
    baselineRef.current = { date: next.date, time: next.time }
    setDraft(next)
    clearExpenseDraft()
  }

  function confirmClear() {
    resetCreateForm()
    setClearConfirmOpen(false)
    showToast('已清空')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    // 保存前再实时核对，避免对方中途开启保护后仍被改掉
    if (initial) {
      const selfId = String(pb.authStore.record?.id ?? '')
      try {
        const live = await resolveExpenseProtectedLive(initial, selfId)
        if (live.blocked) {
          showToast(expenseProtectedToast())
          return
        }
      } catch {
        showToast(expenseProtectVerifyFailToast())
        return
      }
    }

    const tripName = (initial?.tripName || currentTrip || draft.tripName).trim()
    if (!tripName) {
      showToast('请先选择行程')
      return
    }

    const amount = Number(draft.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast('请输入正确的金额')
      return
    }

    const txForValidate: TransactionType =
      spaceType === 'daily' && draft.transactionType === 'income'
        ? 'income'
        : 'expense'
    const allowedCats = categoriesForTransaction(tripName, txForValidate)
    if (
      !draft.category ||
      !(allowedCats as readonly string[]).includes(draft.category)
    ) {
      showToast('请选择类别')
      return
    }
    const category = draft.category as Category
    if (draft.date.trim() === '') {
      showToast('请填写日期')
      return
    }

    const poolMeta = draftPoolAsMetadata(draft)
    const titleError = validateCategoryTitle(
      category,
      poolMeta,
      draft.item,
      tripName,
      txForValidate,
    )
    if (titleError) {
      showToast(titleError)
      return
    }

    // 交通/住宿/门票：列表标题由专属字段（及交通快捷标签）拼出；日常改走说明框
    const composed =
      txForValidate === 'expense' &&
      usesCategoryExtraFields(category, tripName)
        ? composeItemFromMetadata(category, poolMeta, draft.item)
        : ''
    const item = composed || draft.item.trim()

    // 提交清洗：只按最终分类提取所需 metadata，其它池字段丢弃不入库
    // 旅行账本一律支出；日常才允许收入
    const transactionType = txForValidate
    const payload: ExpenseDraft = {
      date: draft.date,
      time: draft.time.trim(),
      location: draft.location.trim(),
      tripName,
      category,
      item,
      amount,
      currency: draft.currency,
      paymentMethod:
        transactionType === 'income' ? '' : draft.paymentMethod,
      receipt: preservedReceipt(initial),
      note: draft.note.trim(),
      transactionType,
      metadata:
        transactionType === 'income'
          ? undefined
          : metadataForCategory(category, poolMeta),
    }

    setSubmitting(true)
    try {
      const result = await onSubmit(payload)
      // false：上层没收下（未选账本 / 登录失效）；草稿保留。
      if (result === false) return
      if (!initial) {
        saveLastCategory(category)
        resetCreateForm()
      }
    } finally {
      setSubmitting(false)
    }
  }

  const currencyMode = useCurrencyDisplayMode()
  const primaryTotal = tripOverview?.totals[0]
  const secondaryTotals = tripOverview?.totals.slice(1) ?? []
  const dailyBalance = tripOverview?.dailyBalance

  function handleOpenTripDetail() {
    // 必须用完整行程名（如「珠海2026年10月」）去足迹筛选。
    // tripOverview.name 是展示用短名（去掉年月），拿去匹配会变成 0 笔空列表。
    const tripName = currentTrip?.trim() || draft.tripName.trim()
    if (!tripName) {
      showToast('暂无行程')
      return
    }
    onNavigateToTripDetail?.(tripName)
  }

  const progressStrip = tripOverview ? (
    <button
      type="button"
      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border-0 bg-white/80 px-3.5 py-2.5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] transition-transform duration-150 active:scale-[0.98] active:opacity-80"
      onClick={handleOpenTripDetail}
    >
      <p className="shrink-0 text-[11px] font-light text-[#94a3b8]">
        {spaceType === 'daily' ? '本月结余' : '本次行程已记'}
      </p>
      <div className="flex min-w-0 items-center gap-1">
        <div className="min-w-0 text-right">
          {tripOverview.count > 0 &&
          (spaceType === 'daily' ? dailyBalance : primaryTotal) ? (
            <>
              <p
                className={`truncate text-sm font-semibold tracking-wide ${
                  spaceType === 'daily' && (dailyBalance?.balance ?? 0) < 0
                    ? 'text-rose-500'
                    : 'text-[#1e293b]'
                }`}
              >
                {tripOverview.count} 笔 ·{' '}
                {spaceType === 'daily' && dailyBalance
                  ? formatPrimaryAmount(
                      dailyBalance.currency,
                      dailyBalance.balance,
                      currencyMode,
                    )
                  : formatPrimaryAmount(
                      primaryTotal!.currency,
                      primaryTotal!.amount,
                      currencyMode,
                    )}
              </p>
              {spaceType === 'daily' && dailyBalance ? (
                <p className="mt-0.5 truncate text-[10px] font-light leading-tight tracking-wide text-[#94a3b8]">
                  收入{' '}
                  {formatAmountWithCurrency(
                    dailyBalance.income,
                    dailyBalance.currency,
                    currencyMode,
                  )}{' '}
                  · 支出{' '}
                  {formatAmountWithCurrency(
                    dailyBalance.expense,
                    dailyBalance.currency,
                    currencyMode,
                  )}
                </p>
              ) : secondaryTotals.length > 0 ? (
                <p className="mt-0.5 truncate text-[10px] font-light leading-tight tracking-wide text-[#94a3b8]">
                  {secondaryTotals
                    .map((row) =>
                      formatAmountWithCurrency(row.amount, row.currency, currencyMode),
                    )
                    .join(' · ')}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-sm font-light text-[#94a3b8]">暂无记录</p>
          )}
        </div>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0 text-[#94a3b8]"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
      </div>
    </button>
  ) : null

  const formBlock = (
    <ExpenseFormFields
      draft={draft}
      update={update}
      fillHeight={fillHeight}
      spaceType={spaceType}
    />
  )

  const submitButton = (
    <button
      className="w-full rounded-xl bg-[#4a5568] py-3.5 font-light text-white transition-opacity duration-200 active:opacity-85 disabled:opacity-60"
      type="submit"
      disabled={submitting}
    >
      {initial ? '保存修改' : submitting ? '提交中…' : '记下这笔'}
    </button>
  )

  const bottomDock = (
    <div className="flex flex-col gap-3">
      {progressStrip}
      {submitButton}
    </div>
  )

  const clearControl =
    !initial && dirty ? (
      <div className="flex shrink-0 justify-end">
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#f1f5f9]/80 px-2.5 py-1 text-xs font-light text-[#7a8a9e] transition-opacity active:opacity-60"
          onClick={() => setClearConfirmOpen(true)}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4 text-[#94a3b8]"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 6h18" />
            <path d="M8 6V4h8v2" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
            <path d="M10 11v6M14 11v6" />
          </svg>
          清空
        </button>
      </div>
    ) : null

  const clearModal = (
    <CenterModal
      open={clearConfirmOpen}
      title="清空填写"
      onClose={() => setClearConfirmOpen(false)}
      onConfirm={confirmClear}
      confirmLabel="确认清空"
    >
      <p className="px-5 py-3 text-sm font-light leading-relaxed text-[#787774]">
        确认清空当前填写的账单吗？本地草稿也会一起删除。
      </p>
    </CenterModal>
  )

  if (fillHeight) {
    return (
      <>
        <form
          className="flex min-h-0 flex-1 flex-col overflow-hidden pt-1"
          onSubmit={handleSubmit}
        >
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4 scrollbar-hide">
            {clearControl}
            {formBlock}
          </div>
          <div
            aria-hidden={isKeyboardOpen}
            className={`overflow-hidden bg-gradient-to-t from-[#f5f5f4] via-[#f5f5f4]/90 to-transparent transition-[max-height,opacity,transform,padding] duration-200 ease-out ${
              isKeyboardOpen
                ? 'pointer-events-none max-h-0 translate-y-full opacity-0 pb-0 pt-0'
                : 'max-h-40 translate-y-0 opacity-100 pb-2 pt-3'
            }`}
          >
            {bottomDock}
          </div>
        </form>
        {clearModal}
      </>
    )
  }

  return (
    <>
      <form className="overflow-visible pt-2 pb-4" onSubmit={handleSubmit}>
        {clearControl ? <div className="mb-1">{clearControl}</div> : null}
        {formBlock}
        <div className="mt-5">{bottomDock}</div>
      </form>
      {clearModal}
    </>
  )
}
