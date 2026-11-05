/**
 * @file 记账 / 编辑账单表单
 * @description
 * 金额在表单内保持字符串，避免受控输入把正在输入的小数点截成 Number。
 * 新建模式静默草稿：防抖写入 localStorage，挂载时恢复；提交成功或手动清空时删除。
 * 切换行程只改 tripName，保留其余填写。编辑模式不走草稿。
 */
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { loadDefaultCurrency } from '@/storage'
import type { Category, Expense } from '@/types'
import { CATEGORIES } from '@/types'
import { showToast } from '@/components/ui/Toast'
import CenterModal from '@/components/ui/CenterModal'
import ExpenseFormFields from '@/components/business/expense/ExpenseFormFields'
import {
  clearExpenseDraft,
  isExpenseDraftMeaningful,
  loadExpenseDraft,
  saveExpenseDraft,
} from '@/components/business/expense/expenseDraftStorage'
import {
  datesFor,
  defaultDateForTrip,
  formatPrimaryAmount,
  preservedReceipt,
  todayLocal,
  type ExpenseDraft,
  type FormDraft,
} from './expenseFormHelpers'
import {
  composeItemFromMetadata,
  metadataForCategory,
  parseExpenseMetadata,
  usesCategoryExtraFields,
  validateCategoryTitle,
} from '@/lib/expenseMetadata'

type TripChoice = {
  name: string
  dates: string[]
}

type TripOverview = {
  name: string
  count: number
  totals: { currency: string; amount: number }[]
}

type ExpenseFormProps = {
  /** 编辑模式传入已有账单；缺省则为新建。 */
  initial?: Expense
  trips: TripChoice[]
  /** 全局当前行程；新建时用于锁定 tripName。 */
  currentTrip: string | null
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

function emptyCreateDraft(
  trips: TripChoice[],
  tripName: string,
): FormDraft {
  return {
    date: defaultDateForTrip(datesFor(trips, tripName), todayLocal()),
    time: '',
    location: '',
    tripName,
    category: '' as Category,
    item: '',
    amount: '',
    currency: loadDefaultCurrency(),
    paymentMethod: '',
    receipt: '',
    note: '',
    metadata: {},
  }
}

/**
 * @description 记账/编辑表单：金额+类别+明细字段，校验后通过 onSubmit 交出草稿。
 */
export default function ExpenseForm({
  initial,
  trips,
  currentTrip,
  tripOverview,
  fillHeight = false,
  isKeyboardOpen = false,
  onNavigateToTripDetail,
  onSubmit,
}: ExpenseFormProps) {
  const startingTrip = initial?.tripName.trim() || currentTrip?.trim() || ''
  const [draft, setDraft] = useState<FormDraft>(() => {
    if (initial) {
      return {
        date: initial.date,
        time: initial.time ?? '',
        location: initial.location ?? '',
        tripName: startingTrip,
        category: initial.category,
        item: initial.item ?? '',
        amount: String(initial.amount),
        currency: initial.currency ?? loadDefaultCurrency(),
        paymentMethod: initial.paymentMethod ?? '',
        receipt: preservedReceipt(initial),
        note: initial.note ?? '',
        metadata: parseExpenseMetadata(initial.metadata),
      }
    }
    return emptyCreateDraft(trips, startingTrip)
  })
  /** 新建：恢复草稿完成前不写回，避免空表覆盖已存草稿。 */
  const [draftReady, setDraftReady] = useState(Boolean(initial))
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const dirty = useMemo(
    () => !initial && isExpenseDraftMeaningful(draft),
    [draft, initial],
  )

  // 新建挂载：读本地草稿回填（行程取当前全局，其余保留）。
  useEffect(() => {
    if (initial) {
      setDraftReady(true)
      return
    }
    const saved = loadExpenseDraft()
    if (saved) {
      const trip = currentTrip?.trim() || saved.tripName.trim() || ''
      setDraft({
        ...saved,
        tripName: trip || saved.tripName,
        receipt: '',
      })
      showToast('已为您恢复上次未完成的记账')
    }
    setDraftReady(true)
    // 仅挂载时恢复一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial])

  /**
   * 仅同步行程名：用户可能已填金额/类别，切换全局行程时不能整表重置。
   * 编辑模式（有 initial）完全跳过；草稿随 tripName 一起防抖落盘。
   */
  useEffect(() => {
    if (initial) return
    const next = currentTrip?.trim() || ''
    if (!next) return
    setDraft((current) =>
      current.tripName === next ? current : { ...current, tripName: next },
    )
  }, [currentTrip, initial])

  // 防抖静默保存；清空无意义内容时删 key。
  useEffect(() => {
    if (initial || !draftReady) return
    const timer = window.setTimeout(() => {
      saveExpenseDraft(draft)
    }, 500)
    return () => window.clearTimeout(timer)
  }, [draft, draftReady, initial])

  function update(field: keyof FormDraft, value: string) {
    setDraft((current) => {
      if (field === 'category') {
        // 切换分类：保留已填 metadata，切回对应分类时仍可见；提交时再按分类裁剪
        return { ...current, category: value as Category }
      }
      return { ...current, [field]: value }
    })
  }

  function updateMeta(key: string, value: string) {
    setDraft((current) => ({
      ...current,
      metadata: { ...(current.metadata ?? {}), [key]: value },
    }))
  }

  function resetCreateForm() {
    const trip = currentTrip?.trim() || draft.tripName.trim() || ''
    setDraft(emptyCreateDraft(trips, trip))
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

    const tripName = (initial?.tripName || currentTrip || draft.tripName).trim()
    if (!tripName) {
      showToast('请先选择行程')
      return
    }

    // 1) 金额（全部分类通用）→ 2) 分类文本字段；任一项失败立即中断，不发请求
    const amount = Number(draft.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast('请输入正确的金额')
      return
    }

    const categoryMissing = !(CATEGORIES as readonly string[]).includes(draft.category)
    if (categoryMissing) {
      showToast('请选择类别')
      return
    }
    if (draft.date.trim() === '') {
      showToast('请填写日期')
      return
    }

    const titleError = validateCategoryTitle(
      draft.category,
      draft.metadata,
      draft.item,
    )
    if (titleError) {
      showToast(titleError)
      return
    }

    // 交通/住宿/门票：列表标题由专属字段拼出；其它分类仍用说明框
    const item = usesCategoryExtraFields(draft.category)
      ? composeItemFromMetadata(draft.category, draft.metadata)
      : draft.item.trim()

    const payload: ExpenseDraft = {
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
      metadata: metadataForCategory(draft.category, draft.metadata),
    }

    setSubmitting(true)
    try {
      const result = await onSubmit(payload)
      // false：上层没收下（未选账本 / 登录失效）；草稿保留。
      if (result === false) return
      if (!initial) {
        resetCreateForm()
      }
    } finally {
      setSubmitting(false)
    }
  }

  const primaryTotal = tripOverview?.totals[0]
  const secondaryTotals = tripOverview?.totals.slice(1) ?? []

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
      <p className="shrink-0 text-[11px] font-light text-[#94a3b8]">本次行程已记</p>
      <div className="flex min-w-0 items-center gap-1">
        <div className="min-w-0 text-right">
          {tripOverview.count > 0 && primaryTotal ? (
            <>
              <p className="truncate text-sm font-semibold tracking-wide text-[#1e293b]">
                {tripOverview.count} 笔 ·{' '}
                {formatPrimaryAmount(primaryTotal.currency, primaryTotal.amount)}
              </p>
              {secondaryTotals.length > 0 ? (
                <p className="mt-0.5 truncate text-[10px] font-light leading-tight tracking-wide text-[#94a3b8]">
                  {secondaryTotals
                    .map((row) => `${row.currency} ${row.amount.toFixed(2)}`)
                    .join(' · ')}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-sm font-light text-[#94a3b8]">暂无记录</p>
          )}
        </div>
        {/* Lucide ChevronRight：暗示可进行程详情 */}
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
      onMetaChange={updateMeta}
      fillHeight={fillHeight}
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
          {/* Lucide Trash2 线描，避免 Emoji */}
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
          {/*
            键盘弹起时收起并释放高度：仅 translate/opacity 仍占 flex 空间，
            必须配合 max-h/padding 塌缩，否则仍会挡住备注等字段。
          */}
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
