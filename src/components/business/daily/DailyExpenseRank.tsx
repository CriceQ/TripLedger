/**
 * @file 日常统计 · 支出排行 Top N
 * @description 按单笔金额降序；仅展示支出，点击进入编辑。
 */
import { useMemo } from 'react'
import type { Expense } from '@/types'
import { DASHBOARD_CARD } from '@/components/business/summary/summaryModel'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'
import { formatExpenseTime } from '@/utils/formatRecordTime'

type Props = {
  expenses: Expense[]
  /** 最多展示条数，默认 5 */
  limit?: number
  onEdit: (id: string) => void
}

/** @description 统计页支出金额 Top N 列表 */
export default function DailyExpenseRank({
  expenses,
  limit = 5,
  onEdit,
}: Props) {
  const currencyMode = useCurrencyDisplayMode()

  const topRows = useMemo(() => {
    const onlyExpense = expenses.filter(
      (row) => row.transactionType !== 'income',
    )
    return [...onlyExpense]
      .sort((a, b) => {
        if (b.amount !== a.amount) return b.amount - a.amount
        // 金额相同：较新在前，保证排序稳定
        return b.date.localeCompare(a.date)
      })
      .slice(0, limit)
  }, [expenses, limit])

  if (topRows.length === 0) {
    return (
      <section className={`${DASHBOARD_CARD} px-5 py-4`}>
        <p className="text-sm font-light text-[#787774]">支出排行</p>
        <p className="mt-3 text-sm font-light text-[#9ca3af]">
          该时段暂无支出
        </p>
      </section>
    )
  }

  return (
    <section className={`${DASHBOARD_CARD} px-5 py-4`}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-light text-[#787774]">支出排行</p>
        <p className="text-[11px] font-light text-[#c4c0ba]">按金额 · Top {limit}</p>
      </div>
      <ul className="mt-3 divide-y divide-[#f0eeea]">
        {topRows.map((row, index) => (
          <li key={row.id}>
            <button
              type="button"
              className="flex w-full items-center gap-3 py-3 text-left transition-opacity active:opacity-70"
              onClick={() => onEdit(row.id)}
            >
              <span className="w-5 shrink-0 text-center text-xs font-light tabular-nums text-[#c4c0ba]">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-light text-[#4a5568]">
                  {row.category}
                  {row.note?.trim() ? (
                    <span className="text-[#9ca3af]"> · {row.note.trim()}</span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-[11px] font-light tabular-nums text-[#c4c0ba]">
                  {formatExpenseTime(row.date, row.time)}
                </p>
              </div>
              <p className="shrink-0 text-sm font-medium tabular-nums text-[#1e293b]">
                {formatAmountWithCurrency(row.amount, row.currency, currencyMode)}
              </p>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
