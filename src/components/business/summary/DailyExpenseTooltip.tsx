/**
 * @file 日常支出构成 · 深色轻量气泡 Tooltip
 * @description 微信记账风小黑条：分类名 + 金额 >；整块可点进明细。
 */
import {
  formatAmountWithCurrency,
  type CurrencyDisplayMode,
} from '@/utils/currencyDisplay'

type TipPayloadEntry = {
  name?: unknown
  value?: unknown
  payload?: {
    category?: string
    name?: string
    value?: number
    amount?: number
  }
}

type Props = {
  active?: boolean
  payload?: ReadonlyArray<TipPayloadEntry>
  currency: string
  currencyMode: CurrencyDisplayMode
  /** 本地选中的分类（进度条联动时 payload 可能为空） */
  fallbackCategory?: string
  fallbackValue?: number
  /** 尖角朝向：above=尖角朝下指环；below=尖角朝上 */
  tipSide?: 'above' | 'below'
  onConfirm: (category: string) => void
}

/**
 * @description Recharts content 渲染器：深色圆角气泡，水平居中锚点，点击才跳转明细
 */
export function DailyExpenseTooltipContent({
  active,
  payload,
  currency,
  currencyMode,
  fallbackCategory,
  fallbackValue,
  tipSide = 'above',
  onConfirm,
}: Props) {
  const entry = payload?.[0]
  const raw = entry?.payload
  const category =
    raw?.category ||
    raw?.name ||
    (typeof entry?.name === 'string' ? entry.name : '') ||
    fallbackCategory ||
    ''
  const value =
    typeof raw?.value === 'number'
      ? raw.value
      : typeof raw?.amount === 'number'
        ? raw.amount
        : typeof entry?.value === 'number'
          ? entry.value
          : (fallbackValue ?? 0)

  if ((!active && !fallbackCategory) || !category) return null

  const amountText = formatAmountWithCurrency(value, currency, currencyMode)

  return (
    <button
      type="button"
      data-breakdown-tip
      className="relative -translate-x-1/2 rounded-lg bg-[#2d3748] px-3 py-2 text-left shadow-[0_4px_14px_rgba(15,23,42,0.28)] transition-opacity active:opacity-85"
      onClick={(event) => {
        event.stopPropagation()
        onConfirm(category)
      }}
    >
      <p className="text-[10px] font-light leading-none text-[#cbd5e1]">
        {category}
      </p>
      <p className="mt-1.5 flex items-center gap-1 text-[13px] font-medium tabular-nums leading-none text-white">
        <span>{amountText}</span>
        <span className="text-[11px] font-light text-[#94a3b8]" aria-hidden>
          ›
        </span>
      </p>
      {/* 尖角：指向圆环，不悬空 */}
      <span
        aria-hidden
        className={`absolute left-1/2 -translate-x-1/2 border-x-[5px] border-x-transparent ${
          tipSide === 'above'
            ? 'top-full border-t-[5px] border-t-[#2d3748]'
            : 'bottom-full border-b-[5px] border-b-[#2d3748]'
        }`}
      />
    </button>
  )
}
