/**
 * @file 记账 / 编辑账单表单
 * @description
 * 金额在表单内保持字符串，避免受控输入把正在输入的小数点截成 Number。
 * 新建锁定当前行程，提交后只清易变字段，方便连续记账；编辑模式不改原行程。
 * 票据字段仍随草稿提交：UI 已去掉上传，故始终回落空串以兼容旧数据与同步协议。
 */
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { loadDefaultCurrency } from '@/storage'
import type { Category, Expense } from '@/types'
import { CATEGORIES } from '@/types'
import { showToast } from '@/components/ui/Toast'
import ExpenseFormFields from '@/components/business/expense/ExpenseFormFields'
import {
  datesFor,
  defaultDateForTrip,
  formatPrimaryAmount,
  preservedReceipt,
  todayLocal,
  type ExpenseDraft,
  type FormDraft,
} from './expenseFormHelpers'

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
   * 记账 Tab：锁死高度、中间滚动、提交钉在底部；
   * 列表内编辑则走文档流布局（fillHeight=false）。
   */
  fillHeight?: boolean
  onSubmit: (draft: ExpenseDraft) => void
}

/**
 * @description 记账/编辑表单：金额+类别+明细字段，校验后通过 onSubmit 交出草稿。
 * @param props.initial 编辑时回填；缺省为新建并在提交后清空易变字段
 * @param props.trips 行程列表，用于按行程推默认日期
 * @param props.currentTrip 当前选中行程名
 * @param props.tripOverview 可选行程汇总条
 * @param props.fillHeight 是否采用「钉底提交」布局
 * @param props.onSubmit 校验通过后的草稿回调
 * @returns 记账 Tab 为中间滚动、提交钉底；列表内编辑为文档流表单
 */
export default function ExpenseForm({
  initial,
  trips,
  currentTrip,
  tripOverview,
  fillHeight = false,
  onSubmit,
}: ExpenseFormProps) {
  // 优先编辑项行程，其次全局当前行程；trim 防空白名污染。都空时留空串，提交时再提示选择行程。
  const startingTrip = initial?.tripName.trim() || currentTrip?.trim() || ''
  // 可选文本用空串兜底：受控 input 不能接收 undefined。无币种时读本地偏好（非法值在 storage 内回落 CNY，这里不再发请求）。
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

  /**
   * 仅同步行程名：用户可能已填金额/类别，切换全局行程时不能整表重置。
   * 编辑模式（有 initial）完全跳过，避免覆盖账单原行程。
   */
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
        // Category 联合类型需显式断言，避免 [field] 宽化为 string。
        return { ...current, category: value as Category }
      }
      return { ...current, [field]: value }
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    // 编辑保留原行程；新建优先全局当前行程，再退回表单内字段。
    const tripName = (initial?.tripName || currentTrip || draft.tripName).trim()
    if (!tripName) {
      showToast('请先选择行程')
      return
    }

    const amount = Number(draft.amount)
    const item = draft.item.trim()
    const categoryMissing = !(CATEGORIES as readonly string[]).includes(draft.category)
    // 类别必须在枚举内；金额须有限且 >0，挡住 NaN / 0 / 负数。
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

    // 新建成功后清空易变字段，保留币种/日期/行程，方便连续记多笔。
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

  // totals[0] 作主展示；其余币种压到次行，避免主行过长。无汇总时次行用空数组，避免对 undefined 做 map。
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
                {/* 次行同样两位小数，和主币种 formatPrimaryAmount 对齐 */}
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
    <ExpenseFormFields draft={draft} update={update} />
  )

  const submitButton = (
    <button
      className="w-full rounded-xl bg-[#4a5568] px-5 py-3 font-light text-white transition-opacity duration-300 active:opacity-80"
      type="submit"
    >
      {initial ? '保存修改' : '记下这笔'}
    </button>
  )

  // 记账 Tab：中间可滚、底部钉提交；渐变条遮住滚动内容与按钮的硬切割。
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
