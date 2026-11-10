/**
 * @file 汇总卡文字列表视图（多币种副行 + 分类点）
 */
import { getCategoryColor } from '@/config/theme'
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'
import type { CurrencyDisplayMode } from '@/utils/currencyDisplay'
import type { CurrencySummary } from '@/components/business/summary/summaryModel'
import type { Category } from '@/types'

type SummaryListViewProps = {
  summaries: CurrencySummary[]
  categories: { category: Category; total: number }[]
  primaryCurrency: string
  currencyMode: CurrencyDisplayMode
  isAll: boolean
  totalCount: number
}

/**
 * @description list 视图正文；类名与拆分前一致。
 */
export default function SummaryListView({
  summaries,
  categories,
  primaryCurrency,
  currencyMode,
  isAll,
  totalCount,
}: SummaryListViewProps) {
  return (
    <>
      {summaries.length > 1 ? (
        <div className="mt-1.5 space-y-0.5">
          {summaries.slice(1).map((summary) => (
            <p
              key={summary.currency}
              className="text-[10px] font-light tabular-nums text-mute"
            >
              {formatAmountWithCurrency(
                summary.total,
                summary.currency,
                currencyMode,
              )}{' '}
              · {summary.count} 笔
            </p>
          ))}
        </div>
      ) : null}

      {isAll && categories.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          {categories.map((row) => (
            <span
              key={row.category}
              className="inline-flex max-w-[calc(50%-0.5rem)] min-w-0 items-center gap-1.5"
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: getCategoryColor(row.category) }}
              />
              <span className="truncate text-[11px] font-light text-mute-warm-soft">
                {row.category}
              </span>
              <span className="shrink-0 text-[11px] font-medium tabular-nums text-ink-soft">
                {formatAmountWithCurrency(
                  row.total,
                  primaryCurrency,
                  currencyMode,
                )}
              </span>
            </span>
          ))}
        </div>
      ) : null}

      {!isAll ? (
        <p className="mt-2 text-[11px] font-light text-mute-warm-soft">
          该分类共计 {totalCount} 笔账单
        </p>
      ) : null}
    </>
  )
}
