/**
 * @file 足迹页支出汇总卡
 * @description
 * 按币种汇总；主币种放大显示，其余币种列在下方。
 * 分类条最小宽度 4%：金额极小时仍可见色条，避免「看不见可点」。
 */
import type { Category, Expense } from '../types'
import { CATEGORIES, CURRENCIES } from '../types'
import {
  CATEGORY_BAR_COLORS,
  categoryAccent,
  LEDGER_CARD,
} from '../theme'

type CurrencySummary = {
  currency: string
  total: number
  count: number
  byCategory: { category: Category; total: number }[]
}

/**
 * @description 将账单聚合成「币种 → 分类」；币种顺序：预设 CURRENCIES 优先，其余追加
 */
function summarize(expenses: Expense[]): CurrencySummary[] {
  const totals = new Map<string, Map<Category, number>>()
  const counts = new Map<string, number>()

  for (const expense of expenses) {
    const byCategory = totals.get(expense.currency) ?? new Map<Category, number>()
    byCategory.set(
      expense.category,
      (byCategory.get(expense.category) ?? 0) + expense.amount,
    )
    totals.set(expense.currency, byCategory)
    counts.set(expense.currency, (counts.get(expense.currency) ?? 0) + 1)
  }

  const ordered = [
    ...CURRENCIES.filter((currency) => totals.has(currency)),
    ...[...totals.keys()].filter(
      (currency) => !(CURRENCIES as readonly string[]).includes(currency),
    ),
  ]

  return ordered.map((currency) => {
    const byCategory = totals.get(currency) ?? new Map<Category, number>()
    // 按 CATEGORIES 固定顺序输出，色条顺序稳定
    const rows = CATEGORIES.flatMap((category) => {
      const total = byCategory.get(category) ?? 0
      return total === 0 ? [] : [{ category, total }]
    })
    const total = rows.reduce((sum, row) => sum + row.total, 0)
    return {
      currency,
      total,
      count: counts.get(currency) ?? 0,
      byCategory: rows,
    }
  })
}

type SummaryProps = {
  tripName: string
  expenses: Expense[]
  selectedCategory: string
  onSelectCategory: (category: string) => void
}

/**
 * @description 汇总卡片；点分类条可筛选（回传 onSelectCategory）
 * @param props.tripName 保留入参兼容父组件（当前 UI 未展示）
 * @param props.expenses 已按行程过滤的账单
 * @param props.selectedCategory 空=全部
 */
export default function Summary({
  tripName: _tripName,
  expenses,
  selectedCategory,
  onSelectCategory,
}: SummaryProps) {
  const visible = selectedCategory
    ? expenses.filter((expense) => expense.category === selectedCategory)
    : expenses

  if (!selectedCategory && expenses.length === 0) {
    return <p className="text-sm font-light text-[#9ca3af]">当前筛选没有记录</p>
  }

  const summaries = summarize(visible)
  const primary = summaries[0]
  const totalCount = visible.length
  const amount = primary?.total ?? 0
  const currency = primary?.currency ?? 'CNY'
  const categories = primary?.byCategory ?? []

  return (
    <section className={`${LEDGER_CARD} p-5`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-light text-[#9ca3af]">
          {selectedCategory ? selectedCategory : '总支出'}
        </p>
        <p className="text-[11px] font-light text-[#9ca3af]">共 {totalCount} 笔</p>
      </div>

      <div className="mt-3 flex items-baseline gap-1.5">
        <p className="text-4xl font-semibold tracking-tight tabular-nums text-[#111827]">
          {amount.toFixed(2)}
        </p>
        <p className="text-xs font-medium text-[#6b7280]">{currency}</p>
      </div>

      {summaries.length > 1 ? (
        <div className="mt-2 space-y-0.5">
          {summaries.slice(1).map((summary) => (
            <p key={summary.currency} className="text-xs font-medium text-[#6b7280]">
              {summary.currency} {summary.total.toFixed(2)} · {summary.count} 笔
            </p>
          ))}
        </div>
      ) : null}

      {!selectedCategory && categories.length > 0 ? (
        <div className="mt-4 space-y-3 border-t border-[#e9e9e7] pt-4">
          {categories.length === 1 ? (
            <div>
              <p className="text-[11px] font-light text-[#b0b0ab]">
                {categories[0].category} · 100%
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#f0efeb]">
                <div
                  className="h-full w-full rounded-full opacity-45"
                  style={{
                    backgroundColor: CATEGORY_BAR_COLORS[categories[0].category],
                  }}
                />
              </div>
            </div>
          ) : (
            categories.map((row) => {
              // 下限 4%：极小占比仍可见可点
              const ratio = amount > 0 ? Math.max((row.total / amount) * 100, 4) : 0
              const color = CATEGORY_BAR_COLORS[row.category]
              return (
                <button
                  key={row.category}
                  type="button"
                  className="block w-full text-left"
                  onClick={() => onSelectCategory(row.category)}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <span className="text-[11px] font-light text-[#b0b0ab]">{row.category}</span>
                    <span className="text-[11px] font-medium tabular-nums text-[#9b9a97]">
                      {row.total.toFixed(2)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f0efeb]">
                    <div
                      className="h-full rounded-full opacity-45 transition-[width] duration-300"
                      style={{ width: `${ratio}%`, backgroundColor: color }}
                    />
                  </div>
                </button>
              )
            })
          )}
        </div>
      ) : null}
    </section>
  )
}

/**
 * @description 列表点颜色：复用 theme.categoryAccent
 */
export function categoryDotColor(category: string): string {
  return categoryAccent(category)
}
