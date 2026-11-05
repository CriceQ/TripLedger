/**
 * @file 记账表单字段（金额、类别、明细）
 * @description
 * 金额 → 类别 → 白卡。
 * 交通/住宿/门票隐藏通用说明大框，只显示专属字段；其它分类相反。两者用 grid 行高过渡切换。
 */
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

/** 卡内属性格：浅灰胶囊；子控件拉满，避免右侧空白点不中 */
const metaCell =
  'flex min-h-11 w-full min-w-0 items-stretch rounded-xl bg-[#f8fafc] text-[#475569] [&>*]:min-w-0 [&>*]:flex-1'
/** 备注格：图标 + 输入，整格可点进输入 */
const noteCell =
  'flex min-h-11 w-full min-w-0 items-center gap-1.5 rounded-xl bg-[#f8fafc] px-3 py-2.5 text-[#475569]'

/**
 * @description 记账字段区（紧凑，一屏可见）
 */
export default function ExpenseFormFields({
  draft,
  update,
  onMetaChange,
}: {
  draft: FormDraft
  update: (field: keyof FormDraft, value: string) => void
  onMetaChange: (key: string, value: string) => void
  /** 兼容旧调用；不再纵向撑满 */
  fillHeight?: boolean
}) {
  const amountFilled = draft.amount.trim().length > 0
  const showExtra = usesCategoryExtraFields(draft.category)
  const showItem = !showExtra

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
      </div>

      {/* 两行三列：杂志目录式纯文字选择器，选中深字 + 底横线 */}
      <div className="grid w-full shrink-0 grid-cols-3 gap-x-4 gap-y-3">
        {CATEGORIES.map((category) => {
          const selected = draft.category === category
          return (
            <button
              key={category}
              type="button"
              className="flex w-full items-center justify-center bg-transparent py-1 transition-colors duration-200 ease-out active:opacity-70"
              onClick={() => update('category', category)}
            >
              <span
                className={`inline-block border-b-2 pb-1 text-sm leading-none ${
                  selected
                    ? 'border-[#4a5568] font-medium text-[#1e293b]'
                    : 'border-transparent font-normal text-[#94a3b8]'
                }`}
              >
                {category}
              </span>
            </button>
          )
        })}
      </div>

      {/* 白卡：说明大框 ⇄ 专属字段互斥展开 */}
      <div className="flex flex-col gap-3 rounded-3xl border border-[#e2e8f0] bg-white p-4 shadow-[0_4px_24px_rgba(15,23,42,0.05)]">
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
            showItem ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
          aria-hidden={!showItem}
        >
          <div className="min-h-0 overflow-hidden">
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
              tabIndex={showItem ? 0 : -1}
            />
          </div>
        </div>

        <CategoryExtraFields
          category={draft.category}
          metadata={draft.metadata ?? {}}
          onMetaChange={onMetaChange}
        />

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
