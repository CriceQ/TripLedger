/**
 * @file 记账金额区：币种触发器 + 自定义数字键盘
 */
import AmountNumPad from '@/components/ui/AmountNumPad'
import CurrencyTrigger from '@/components/business/expense/CurrencyTrigger'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import {
  useBaseCurrency,
  useEnsureExchangeRates,
  useExchangeRates,
} from '@/hooks/useFx'
import { currencyLabel } from '@/utils/currencyDisplay'
import { convertToBase, formatBaseApprox } from '@/utils/fx'

type Props = {
  amount: string
  currency: string
  onAmountChange: (value: string) => void
  onCurrencyChange: (value: string) => void
  /** 供父级在其它输入获得焦点时收起键盘 */
  numPadOpen: boolean
  onNumPadOpenChange: (open: boolean) => void
}

/** 金额只读输入 + 底部浮层数字键盘 */
export default function ExpenseAmountField({
  amount,
  currency,
  onAmountChange,
  onCurrencyChange,
  numPadOpen,
  onNumPadOpenChange,
}: Props) {
  useEnsureExchangeRates()
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()
  const currencyMode = useCurrencyDisplayMode()
  const amountFilled = amount.trim().length > 0
  const amountCompact = amount.length > 7 || /[+\-×÷]/.test(amount)
  const amountNum = Number(amount.replace(/,/g, ''))
  const converted =
    amountFilled && Number.isFinite(amountNum) && amountNum > 0
      ? convertToBase(amountNum, currency, baseCurrency, rates)
      : null
  const showConverted =
    converted != null &&
    currency.trim().toUpperCase() !== baseCurrency.trim().toUpperCase()

  function openPad(target?: HTMLElement | null) {
    onNumPadOpenChange(true)
    target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  return (
    <div className="relative z-20 shrink-0 py-0.5">
      <div className="flex items-baseline gap-2.5 overflow-visible">
        <CurrencyTrigger
          value={currency}
          onChange={(value) => {
            onNumPadOpenChange(false)
            onCurrencyChange(value)
          }}
        />
        <input
          className={`min-w-0 flex-1 scroll-mb-28 appearance-none border-none bg-transparent font-light leading-none tracking-tight outline-none placeholder:text-mute focus:outline-none caret-transparent ${
            amountCompact ? 'text-3xl' : 'text-6xl'
          } ${amountFilled || numPadOpen ? 'text-ink-deep' : 'text-mute'}`}
          inputMode="none"
          readOnly
          type="text"
          placeholder="0.00"
          value={amount}
          aria-label="金额"
          onClick={(event) => openPad(event.currentTarget)}
          onFocus={(event) => {
            event.currentTarget.blur()
            openPad(event.currentTarget)
          }}
        />
      </div>
      {showConverted ? (
        <p className="mt-1.5 text-[10px] font-light tabular-nums text-gray-400">
          {formatBaseApprox(converted, baseCurrency, currencyMode)}
        </p>
      ) : currency.trim().toUpperCase() !== baseCurrency && amountFilled ? (
        <p className="mt-1.5 text-[10px] font-light text-gray-400">
          暂无 {currencyLabel(currency, currencyMode)} 汇率，可到设置里刷新或手填
        </p>
      ) : null}

      <AmountNumPad
        open={numPadOpen}
        value={amount}
        onChange={onAmountChange}
        onClose={() => onNumPadOpenChange(false)}
      />
    </div>
  )
}
