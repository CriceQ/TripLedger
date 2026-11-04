/**
 * @file 记账 / 编辑账单表单
 * @description
 * 金额在表单内保持字符串，避免受控输入把正在输入的小数点截成 Number。
 * 新建锁定当前行程，提交后只清易变字段，方便连续记账；编辑模式不改原行程。
 * 票据字段仍随草稿提交：UI 已去掉上传，故始终回落空串以兼容旧数据与同步协议。
 */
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

/** 提交给上层的草稿：去掉服务端/本地生成的 id、创建者与 pending 标记。 */
type ExpenseDraft = Omit<
  Expense,
  'id' | 'createdById' | 'createdByName' | 'created' | 'isPending'
>
/**
 * 表单内部草稿：金额保持字符串，避免受控 input 在输入过程中被 Number 截断小数点。
 */
type FormDraft = Omit<ExpenseDraft, 'amount'> & { amount: string }

/**
 * 统一下划线控件样式：并排字段（日期/时间、支付/备注）必须同高同内边距，
 * 否则视觉上会「一高一矮」。
 */
const underlineField =
  'box-border flex h-8 w-full min-w-0 items-center border-0 border-b border-gray-200 bg-transparent px-0 py-0 text-sm font-light leading-none text-[#37352f] outline-none transition-colors duration-500 ease-in-out focus:border-b-gray-400 focus:outline-none'

/** scroll-mb-[120px]：键盘弹起时预留底部空间，避免金额/输入框被遮挡。 */
const softField = `${underlineField} scroll-mb-[120px] placeholder:text-[#9b9a97]`

const lineField = `${underlineField} scroll-mb-[120px] placeholder:text-[#9b9a97]`

/**
 * @description
 * 票据字段仍写入 payload，保证与旧数据/同步协议兼容；
 * UI 已移除收据上传，故新建时始终回落为空串。
 * @param initial 编辑中的原账单；新建时缺省
 * @returns 原票据字符串；没有则为空串
 */
function preservedReceipt(initial?: Expense) {
  return initial?.receipt ?? ''
}

/**
 * @description 本地时区「今天」的 YYYY-MM-DD，避免 toISOString 的 UTC 日界线偏移。
 * @returns 本地日期字符串
 */
function todayLocal(): string {
  const now = new Date()
  // getMonth 从 0 起算，+1 才是公历月；月日补成两位，字符串比较才和日期顺序一致
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/**
 * @description
 * 为当前行程挑一个合理默认日期：
 * - 行程无有效日期 → 今天
 * - 今天落在行程区间内 → 今天（记账最常见）
 * - 否则 → 行程最晚一天（已结束行程补记时更贴近）
 * @param dates 行程日期列表（可能含非法项）
 * @param today 本地今天，YYYY-MM-DD
 * @returns 表单初始日期
 */
function defaultDateForTrip(dates: string[], today: string): string {
  const valid = dates.filter((date) => /^\d{4}-\d{2}-\d{2}/.test(date)).sort()
  if (valid.length === 0) return today
  const earliest = valid[0]
  const latest = valid[valid.length - 1]
  if (today >= earliest && today <= latest) return today
  return latest
}

/**
 * @description 按行程名取日期列表；找不到时返回空数组，避免调用方再做空值判断。
 * @param trips 行程名与日期
 * @param name 目标行程名
 * @returns 该行程的日期；无匹配则为 []
 */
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

/**
 * @description
 * 主币种展示：CNY/¥ 用人民币符号紧贴金额，其它币种用「代码 + 空格」，
 * 避免多币种混排时观感不一致。
 * @param currency 币种代码或符号
 * @param amount 该币种合计
 * @returns 主行金额文案
 */
function formatPrimaryAmount(currency: string, amount: number) {
  // 固定两位小数，和次行 toFixed(2) 对齐，避免主次行位数不齐
  const value = amount.toFixed(2)
  return currency === 'CNY' || currency === '¥' ? `¥${value}` : `${currency} ${value}`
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
 * @description
 * 金额旁的币种下拉：独立组件是为了隔离 open 状态，
 * 避免整表重渲时下拉闪烁。
 * @param props.value 当前币种
 * @param props.onChange 选中后回写表单
 * @returns 币种按钮；打开时附带列表
 */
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

  // 打开时监听外部点击与 Escape，关闭菜单；关闭时不挂监听，减少全局事件负担。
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
      {/* z-20：币种菜单要盖住下方明细卡片（z-10），否则一点击就被挡住 */}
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
        {/* 三列网格：类别数量固定，保证移动端一屏扫完 */}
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

      {/* 紧凑卡片：只按内容撑高，不用 flex-1 / justify-between，避免空白被拉开。 */}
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
