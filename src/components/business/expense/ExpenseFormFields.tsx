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
import { CATEGORIES, PAYMENT_METHODS } from '@/types'
import DatePicker from '@/components/ui/DatePicker'
import LineSelect from '@/components/ui/LineSelect'
import TimePicker from '@/components/ui/TimePicker'
import CurrencyTrigger from '@/components/business/expense/CurrencyTrigger'
import CategoryExtraFields from '@/components/business/expense/CategoryExtraFields'
import {
  itemPlaceholderFor,
  usesCategoryExtraFields,
} from '@/lib/expenseMetadata'
import { type FormDraft } from '@/components/business/expense/expenseFormHelpers'
import {
  useBaseCurrency,
  useEnsureExchangeRates,
  useExchangeRates,
} from '@/hooks/useFx'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { currencyLabel } from '@/utils/currencyDisplay'
import { convertToBase, formatBaseApprox } from '@/utils/fx'

/** 卡内属性格：浅灰胶囊；子控件拉满，避免右侧空白点不中 */
const metaCell =
  'flex min-h-11 w-full min-w-0 items-stretch rounded-xl bg-[#f8fafc] text-[#475569] [&>*]:min-w-0 [&>*]:flex-1'
/** 备注格：图标 + 输入，整格可点进输入 */
const noteCell =
  'flex min-h-11 w-full min-w-0 items-center gap-1.5 rounded-xl bg-[#f8fafc] px-3 py-2.5 text-[#475569]'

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
export default function ExpenseFormFields({
  draft,
  update,
}: {
  draft: FormDraft
  update: (field: keyof FormDraft, value: string) => void
  /** 兼容旧调用；不再纵向撑满 */
  fillHeight?: boolean
}) {
  useEnsureExchangeRates()
  const amountFilled = draft.amount.trim().length > 0
  const showItem = !usesCategoryExtraFields(draft.category)
  const indicatorId = useId()
  const reduceMotion = useReducedMotion()
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()
  const currencyMode = useCurrencyDisplayMode()
  const amountNum = Number(draft.amount.replace(/,/g, ''))
  const converted =
    amountFilled && Number.isFinite(amountNum) && amountNum > 0
      ? convertToBase(amountNum, draft.currency, baseCurrency, rates)
      : null
  const showConverted =
    converted != null &&
    draft.currency.trim().toUpperCase() !== baseCurrency.trim().toUpperCase()
  /** 首屏先关掉弹簧，下划线直接落在默认分类上，避免从左侧滑入 */
  const [indicatorMotionOn, setIndicatorMotionOn] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setIndicatorMotionOn(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <div className="flex flex-col gap-3">
      <div className="relative z-20 shrink-0 py-0.5">
        <div className="flex items-baseline gap-2.5 overflow-visible">
          <CurrencyTrigger
            value={draft.currency}
            onChange={(value) => update('currency', value)}
          />
          <input
            className={`min-w-0 flex-1 scroll-mb-28 appearance-none border-none bg-transparent text-6xl font-light leading-none tracking-tight outline-none placeholder:text-[#cbd5e1] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
              amountFilled ? 'text-[#1e293b]' : 'text-[#cbd5e1]'
            }`}
            inputMode="decimal"
            type="number"
            step="any"
            min="0"
            placeholder="0.00"
            value={draft.amount}
            onChange={(event) => update('amount', event.target.value)}
            onFocus={(event) => {
              event.currentTarget.scrollIntoView({
                block: 'nearest',
                behavior: 'smooth',
              })
            }}
          />
        </div>
        {showConverted ? (
          <p className="mt-1.5 text-[10px] font-light tabular-nums text-gray-400">
            {formatBaseApprox(converted, baseCurrency, currencyMode)}
          </p>
        ) : draft.currency.trim().toUpperCase() !== baseCurrency &&
          amountFilled ? (
          <p className="mt-1.5 text-[10px] font-light text-gray-400">
            暂无 {currencyLabel(draft.currency, currencyMode)} 汇率，可到设置里刷新或手填
          </p>
        ) : null}
      </div>

      {/* 两行三列：layoutId 共享元素，跨行自动飞入/下坠 */}
      <LayoutGroup id={indicatorId}>
        <div className="grid w-full shrink-0 grid-cols-3 gap-x-4 gap-y-3">
          {CATEGORIES.map((category) => {
            const selected = draft.category === category
            return (
              <button
                key={category}
                type="button"
                className="flex w-full items-center justify-center bg-transparent py-1 active:opacity-70"
                onClick={() => update('category', category)}
              >
                <span
                  className={`relative inline-block pb-1.5 text-sm leading-none transition-colors duration-300 ease-in-out ${
                    selected
                      ? 'font-medium text-[#1e293b]'
                      : 'font-normal text-[#94a3b8]'
                  }`}
                >
                  {category}
                  {selected ? (
                    <motion.div
                      layoutId={`tab-indicator-${indicatorId}`}
                      aria-hidden
                      className="pointer-events-none absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#4a5568]"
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

      {/* 白卡：说明大框 ⇄ 专属字段；key 强制重建以统一入场动画 */}
      <div className="flex flex-col gap-3 rounded-3xl border border-[#e2e8f0] bg-white p-4 shadow-[0_4px_24px_rgba(15,23,42,0.05)]">
        <div
          key={draft.category || 'none'}
          className="soft-enter"
        >
          {showItem ? (
            <textarea
              className="h-20 min-h-[80px] max-h-[80px] w-full scroll-mb-28 resize-none rounded-xl border-0 bg-[#f8fafc] px-3.5 py-3 text-lg font-normal leading-relaxed text-[#1e293b] outline-none placeholder:font-light placeholder:text-[#cbd5e1] focus:outline-none"
              value={draft.item}
              onChange={(event) => update('item', event.target.value)}
              onFocus={(event) => {
                event.currentTarget.scrollIntoView({
                  block: 'nearest',
                  behavior: 'smooth',
                })
              }}
              placeholder={itemPlaceholderFor(draft.category)}
              rows={2}
            />
          ) : (
            <CategoryExtraFields
              category={draft.category}
              draft={draft}
              update={update}
            />
          )}
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2.5">
          <div className={metaCell}>
            <DatePicker
              variant="block"
              value={draft.date}
              onChange={(value) => update('date', value)}
            />
          </div>
          <div className={metaCell}>
            <TimePicker
              variant="block"
              value={draft.time}
              onChange={(value) => update('time', value)}
            />
          </div>
          <div className={metaCell}>
            <LineSelect
              variant="block"
              value={draft.paymentMethod}
              onChange={(value) => update('paymentMethod', value)}
              placeholder="支付方式"
              options={PAYMENT_METHODS.map((method) => ({
                value: method,
                label: method,
              }))}
            />
          </div>
          <label className={noteCell}>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 shrink-0 text-[#94a3b8]"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path d="M5 6.5h14v11H5z" strokeLinejoin="round" />
              <path d="M8 10h8M8 13.5h5" strokeLinecap="round" />
            </svg>
            <input
              className="min-w-0 flex-1 scroll-mb-28 border-0 bg-transparent text-sm font-light text-[#37352f] outline-none placeholder:text-[#9b9a97] focus:outline-none"
              type="text"
              value={draft.note}
              onChange={(event) => update('note', event.target.value)}
              onFocus={(event) => {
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
