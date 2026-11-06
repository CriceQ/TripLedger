/**
 * @file 汇总卡预算进度条与超支文案
 */
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'
import type { CurrencyDisplayMode } from '@/utils/currencyDisplay'
import type { BudgetMeta } from '@/components/business/summary/summaryModel'

type SummaryBudgetProps = {
  budgetMeta: BudgetMeta
  showHero: boolean
  baseCurrency: string
  currencyMode: CurrencyDisplayMode
}

/**
 * @description 预算条：挂在金额下、图表上；样式与拆分前一致。
 */
export default function SummaryBudget({
  budgetMeta,
  showHero,
  baseCurrency,
  currencyMode,
}: SummaryBudgetProps) {
  return (
    <div className={`space-y-1 ${showHero ? 'mt-2.5' : 'mt-2'}`}>
      <div
        className={`w-full overflow-hidden rounded-full bg-[#eceae6] ${
          showHero ? 'h-[3px]' : 'h-0.5'
        }`}
      >
        <div
          className="h-full rounded-full transition-[width] duration-300 ease-out"
          style={{
            width: `${budgetMeta.fillPct}%`,
            backgroundColor: budgetMeta.tone.bar,
          }}
        />
      </div>
      <p
        className={`font-light tabular-nums ${
          showHero ? 'text-[11px]' : 'text-[10px]'
        }`}
        style={{ color: budgetMeta.tone.text }}
      >
        {budgetMeta.pendingRates
          ? '暂无汇率，可到设置里刷新后查看预算进度'
          : budgetMeta.tone.over
            ? `已超支 ${formatAmountWithCurrency(
                Math.abs(budgetMeta.remaining),
                baseCurrency,
                currencyMode,
              )}`
            : `已用预算 ${budgetMeta.pct}% · 剩余 ${formatAmountWithCurrency(
                budgetMeta.remaining,
                baseCurrency,
                currencyMode,
              )}`}
      </p>
    </div>
  )
}
