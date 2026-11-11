// size-exempt: 记账主字段区（收支切换/金额/分类指示器/专属字段）一体，硬拆会 props 钻孔
/**
 * @file 记账表单字段（金额、类别、明细）
 * @description
 * 金额 → 类别 → 白卡。
 * 交通/住宿/门票隐藏通用说明大框，只显示专属字段；其它分类相反。
 * 动态区用 key={category} 重挂载 + fadeInUp，保证任意分类切换入场一致。
 * 分类栏用 framer-motion layoutId 指示器：同行如水流，跨行如下坠。
 */
import { useEffect, useId, useState } from 'react'
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion'
import { PAYMENT_METHODS, type Category, type SpaceType } from '@/types'
import DatePicker from '@/components/ui/DatePicker'
import LineSelect from '@/components/ui/LineSelect'
import SegmentedControl from '@/components/ui/SegmentedControl'
import TimePicker from '@/components/ui/TimePicker'
import CategoryExtraFields from '@/components/business/expense/CategoryExtraFields'
import DailyQuickTags from '@/components/business/expense/DailyQuickTags'
import ExpenseAmountField from '@/components/business/expense/ExpenseAmountField'
import {
  categoriesForTransaction,
  itemPlaceholderFor,
  usesCategoryExtraFields,
} from '@/lib/expenseMetadata'
import { useCategoryQuickTags } from '@/hooks/useCustomQuickTags'
import { type FormDraft } from '@/components/business/expense/expenseFormHelpers'

/** 卡内属性格：浅灰胶囊；子控件拉满，避免右侧空白点不中 */
const metaCell =
  'flex min-h-11 w-full min-w-0 items-stretch rounded-xl bg-paper text-ink-soft [&>*]:min-w-0 [&>*]:flex-1'
/** 备注格：图标 + 输入，整格可点进输入 */
const noteCell =
  'flex min-h-11 w-full min-w-0 items-center gap-1.5 rounded-xl bg-paper px-3 py-2.5 text-ink-soft'

/** 水流感弹簧：水平流畅；跨行时 y 位移自然带下坠感 */
const INDICATOR_SPRING = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 30,
  mass: 0.85,
}

/**
 * @description 记账字段区（紧凑，一屏可见）
 */
const TX_OPTIONS = [
  { value: 'expense' as const, label: '支出' },
  { value: 'income' as const, label: '收入' },
]

export default function ExpenseFormFields({
  draft,
  update,
  spaceType = 'travel',
}: {
  draft: FormDraft
  update: (field: keyof FormDraft, value: string) => void
  /** 兼容旧调用；不再纵向撑满 */
  fillHeight?: boolean
  /** 日常账本才显示收支切换 */
  spaceType?: SpaceType
}) {
  // 分类栏以 spaceType 为准，避免旅行账本被行程名启发式套成日常 5 项
  const visibleCategories = categoriesForTransaction(
    draft.tripName,
    draft.transactionType,
    spaceType,
  )
  const showItem = !usesCategoryExtraFields(
    draft.category,
    draft.tripName,
    spaceType,
  )
  // 全局快捷标签：旅行 / 日常共用；无标签则不渲染
  const quickTags = useCategoryQuickTags(draft.category)
  const indicatorId = useId()
  const reduceMotion = useReducedMotion()
  /** 首屏先关掉弹簧，下划线直接落在默认分类上，避免从左侧滑入 */
  const [indicatorMotionOn, setIndicatorMotionOn] = useState(false)
  const [numPadOpen, setNumPadOpen] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setIndicatorMotionOn(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  /** 切收支 / 行程后，分类不在可见列表则回落到该栏第一项 */
  useEffect(() => {
    if (!draft.category) return
    if ((visibleCategories as readonly string[]).includes(draft.category)) return
    const fallback = visibleCategories[0] ?? '其他'
    update('category', fallback)
  }, [
    draft.category,
    draft.tripName,
    draft.transactionType,
    update,
    visibleCategories,
  ])

  function dismissAmountPad() {
    setNumPadOpen(false)
  }

  return (
    <div className="flex flex-col gap-4">
      {spaceType === 'daily' ? (
        <SegmentedControl
          ariaLabel="收支类型"
          options={TX_OPTIONS}
          value={draft.transactionType === 'income' ? 'income' : 'expense'}
          onChange={(value) => {
            dismissAmountPad()
            update('transactionType', value)
          }}
        />
      ) : null}
      <ExpenseAmountField
        amount={draft.amount}
        currency={draft.currency}
        onAmountChange={(value) => update('amount', value)}
        onCurrencyChange={(value) => update('currency', value)}
        numPadOpen={numPadOpen}
        onNumPadOpenChange={setNumPadOpen}
      />

      {/* 两行三列：略加大行列距，避免与快捷标签挤在一起 */}
      <LayoutGroup id={indicatorId}>
        <div className="grid w-full shrink-0 grid-cols-3 gap-x-5 gap-y-4">
          {visibleCategories.map((category) => {
            const selected = draft.category === category
            const incomeMode = draft.transactionType === 'income'
            return (
              <button
                key={category}
                type="button"
                className={`flex w-full items-center justify-center py-1 transition-colors active:opacity-70 ${
                  incomeMode
                    ? selected
                      ? 'rounded-lg bg-slate-200/90'
                      : 'rounded-lg bg-transparent'
                    : 'bg-transparent'
                }`}
                onClick={() => {
                  dismissAmountPad()
                  update('category', category as Category)
                }}
              >
                <span
                  className={`relative inline-block pb-1.5 text-sm leading-none transition-colors duration-300 ease-in-out ${
                    selected
                      ? 'font-medium text-ink-deep'
                      : 'font-normal text-mute'
                  }`}
                >
                  {category}
                  {selected && !incomeMode ? (
                    <motion.div
                      layoutId={`tab-indicator-${indicatorId}`}
                      aria-hidden
                      className="pointer-events-none absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-ink"
                      transition={
                        reduceMotion || !indicatorMotionOn
                          ? { duration: 0 }
                          : INDICATOR_SPRING
                      }
                    />
                  ) : null}
                </span>
              </button>
            )
          })}
        </div>
      </LayoutGroup>

      {quickTags.length > 0 ? (
        <div className="pt-0.5">
          <DailyQuickTags
            tags={quickTags}
            activeValue={draft.item}
            onPick={(tag) => {
              dismissAmountPad()
              update('item', tag)
            }}
          />
        </div>
      ) : null}

      {/* 白卡：说明大框 ⇄ 专属字段；收入态更清透（无支付方式） */}
      <div
        className={`flex flex-col gap-3 rounded-3xl border p-4 shadow-paper ${
          draft.transactionType === 'income'
            ? 'border-emerald-100/80 bg-white'
            : 'border-line bg-white'
        }`}
      >
        <div key={draft.category || 'none'} className="soft-enter">
          {/* 交通/住宿等专属分类：只渲染专属字段，快捷标签仅后台写入 item，不露出大框 */}
          {showItem ? (
            <textarea
              className="h-20 min-h-[80px] max-h-[80px] w-full scroll-mb-28 resize-none rounded-xl border-0 bg-paper px-3.5 py-3 text-lg font-normal leading-relaxed text-ink-deep outline-none placeholder:font-light placeholder:text-mute focus:outline-none"
              value={draft.item}
              onChange={(event) => update('item', event.target.value)}
              onFocus={(event) => {
                dismissAmountPad()
                event.currentTarget.scrollIntoView({
                  block: 'nearest',
                  behavior: 'smooth',
                })
              }}
              placeholder={itemPlaceholderFor(
                draft.category,
                draft.tripName,
                draft.transactionType,
                spaceType,
              )}
              rows={2}
            />
          ) : (
            <CategoryExtraFields
              category={draft.category}
              draft={draft}
              update={update}
              onTextFocus={dismissAmountPad}
            />
          )}
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2.5">
          <div className={metaCell}>
            <DatePicker
              variant="block"
              value={draft.date}
              onChange={(value) => {
                dismissAmountPad()
                update('date', value)
              }}
            />
          </div>
          <div className={metaCell}>
            <TimePicker
              variant="block"
              value={draft.time}
              onChange={(value) => {
                dismissAmountPad()
                update('time', value)
              }}
            />
          </div>
          {draft.transactionType === 'income' ? null : (
            <div className={metaCell}>
              <LineSelect
                variant="block"
                value={draft.paymentMethod}
                onChange={(value) => {
                  dismissAmountPad()
                  update('paymentMethod', value)
                }}
                placeholder="支付方式"
                options={PAYMENT_METHODS.map((method) => ({
                  value: method,
                  label: method,
                }))}
              />
            </div>
          )}
          <label
            className={`${noteCell}${
              draft.transactionType === 'income' ? ' col-span-2' : ''
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 shrink-0 text-mute"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path d="M5 6.5h14v11H5z" strokeLinejoin="round" />
              <path d="M8 10h8M8 13.5h5" strokeLinecap="round" />
            </svg>
            <input
              className="min-w-0 flex-1 scroll-mb-28 border-0 bg-transparent text-sm font-light text-ink-body outline-none placeholder:text-mute-warm-soft focus:outline-none"
              type="text"
              value={draft.note}
              onChange={(event) => update('note', event.target.value)}
              onFocus={(event) => {
                dismissAmountPad()
                event.currentTarget.scrollIntoView({
                  block: 'nearest',
                  behavior: 'smooth',
                })
              }}
              placeholder="备注"
            />
          </label>
        </div>
      </div>
    </div>
  )
}
