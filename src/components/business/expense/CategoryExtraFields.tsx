/**
 * @file 交通 / 住宿 / 门票分类专属字段
 * @description
 * 只按 category 条件渲染 UI；值全部来自全局草稿池，切换分类不清空。
 * 由 ExpenseFormFields 用 key={category} 驱动入场动画。
 */
import type { Category } from '@/types'
import type { FormDraft } from '@/components/business/expense/expenseFormHelpers'

/** 与白卡内日期格左右对齐：同 px-3.5；字号/点击区加大 */
const metaCell =
  'flex min-h-12 w-full min-w-0 items-center gap-2 rounded-xl bg-[#f8fafc] px-3.5 py-3 text-[#475569]'
const metaInput =
  'min-w-0 flex-1 scroll-mb-28 border-0 bg-transparent text-base font-normal leading-snug text-[#1e293b] outline-none placeholder:font-light placeholder:text-[#94a3b8] focus:outline-none'

type PoolField = 'origin' | 'destination' | 'transportNo' | 'lodgingName' | 'spot'

type CategoryExtraFieldsProps = {
  category: Category | ''
  draft: FormDraft
  update: (field: PoolField, value: string) => void
  /** 文本框获得焦点时（如收起金额数字键盘） */
  onTextFocus?: () => void
}

function IconPin() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#94a3b8]" fill="none" stroke="currentColor" strokeWidth={1.5}>
      <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10z" strokeLinejoin="round" />
      <circle cx="12" cy="11" r="1.75" />
    </svg>
  )
}

function IconArrow() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#94a3b8]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  )
}

function IconTrain() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#94a3b8]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 15h16" />
      <path d="M6 15V8.5A2.5 2.5 0 0 1 8.5 6h7A2.5 2.5 0 0 1 18 8.5V15" />
      <path d="M8 18h8" />
      <circle cx="8.5" cy="12" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="12" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  )
}

function IconHotel() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#94a3b8]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 21V8l9-5 9 5v13" />
      <path d="M9 21v-7h6v7" />
    </svg>
  )
}

function IconTicket() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#94a3b8]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9a2 2 0 0 0 0 4v3.5A1.5 1.5 0 0 0 5.5 18h13a1.5 1.5 0 0 0 1.5-1.5V13a2 2 0 0 0 0-4V5.5A1.5 1.5 0 0 0 18.5 4h-13A1.5 1.5 0 0 0 4 5.5V9z" />
      <path d="M12 8v8" strokeDasharray="2 2" />
    </svg>
  )
}

/**
 * @description 按分类渲染专属输入；非交通/住宿/门票时返回 null。
 */
export default function CategoryExtraFields({
  category,
  draft,
  update,
  onTextFocus,
}: CategoryExtraFieldsProps) {
  if (category === '交通') {
    return (
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <label className={metaCell}>
            <IconPin />
            <input
              className={metaInput}
              type="text"
              value={draft.origin}
              onChange={(event) => update('origin', event.target.value)}
              onFocus={onTextFocus}
              placeholder="出发地"
            />
          </label>
          <label className={metaCell}>
            <IconArrow />
            <input
              className={metaInput}
              type="text"
              value={draft.destination}
              onChange={(event) => update('destination', event.target.value)}
              onFocus={onTextFocus}
              placeholder="目的地"
            />
          </label>
        </div>
        <label className={metaCell}>
          <IconTrain />
          <input
            className={metaInput}
            type="text"
            value={draft.transportNo}
            onChange={(event) => update('transportNo', event.target.value)}
            onFocus={onTextFocus}
            placeholder="航班 / 车次（选填）"
          />
        </label>
      </div>
    )
  }

  if (category === '住宿') {
    return (
      <label className={metaCell}>
        <IconHotel />
        <input
          className={metaInput}
          type="text"
          value={draft.lodgingName}
          onChange={(event) => update('lodgingName', event.target.value)}
          onFocus={onTextFocus}
          placeholder="住哪家？如：全季 / 爱彼迎"
        />
      </label>
    )
  }

  if (category === '门票') {
    return (
      <label className={metaCell}>
        <IconTicket />
        <input
          className={metaInput}
          type="text"
          value={draft.spot}
          onChange={(event) => update('spot', event.target.value)}
          onFocus={onTextFocus}
          placeholder="例如：故宫门票 2张"
          aria-label="景点/场馆名称"
        />
      </label>
    )
  }

  return null
}
