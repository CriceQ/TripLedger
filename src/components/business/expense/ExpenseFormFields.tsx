/**
 * @file 记账表单字段（金额、类别、明细）
 */
import { CATEGORIES, PAYMENT_METHODS } from '@/types'
import { CARD_SURFACE, CATEGORY_PILL_IDLE, CATEGORY_PILL_SELECTED } from '@/theme'
import DatePicker from '@/components/ui/DatePicker'
import LineSelect from '@/components/ui/LineSelect'
import TimePicker from '@/components/ui/TimePicker'
import CurrencyTrigger from '@/components/business/expense/CurrencyTrigger'
import { lineField, softField, type FormDraft } from '@/components/business/expense/expenseFormHelpers'

/**
 * @description 金额、类别和明细字段。状态仍由 ExpenseForm 持有。
 * @param props.draft 表单草稿
 * @param props.update 按字段回写草稿
 * @returns 金额区、类别网格和明细卡片
 */
export default function ExpenseFormFields({
  draft,
  update,
}: {
  draft: FormDraft
  update: (field: keyof FormDraft, value: string) => void
}) {
  return (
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
}
