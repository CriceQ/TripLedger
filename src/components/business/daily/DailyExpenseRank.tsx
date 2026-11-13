/**
 * @file 日常统计 · 支出排行 Top 5 + 完整排行入口
 * @description
 * 默认展示前 5 名；「查看完整排行」打开全屏分页详情（getList 按金额倒序）。
 */
import { useMemo, useState } from 'react'
import DailyExpenseRankSheet from '@/components/business/daily/DailyExpenseRankSheet'
import EmptyState from '@/components/ui/EmptyState'
import { DASHBOARD_CARD } from '@/components/business/summary/summaryModel'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useDailyExpenseRank } from '@/hooks/useDailyExpenseRank'
import type { Expense } from '@/types'
import type { DateRange } from '@/utils/dailyLedger'
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'
import { formatExpenseTime } from '@/utils/formatRecordTime'

type Props = {
  spaceId: string | null
  dateRange: DateRange
  /** 短区间已拉明细时优先本地 Top5，避免重复请求 */
  expenses: Expense[]
  /** 细分类；空则不限。远程排行与本地预览共用 */
  category?: string
  onEdit: (id: string) => void
}

function sortByAmountDesc(rows: Expense[]): Expense[] {
  return [...rows].sort((a, b) => {
    if (b.amount !== a.amount) return b.amount - a.amount
    return b.date.localeCompare(a.date)
  })
}

/** @description 统计页支出排行：Top5 + 完整排行入口 */
export default function DailyExpenseRank({
  spaceId,
  dateRange,
  expenses,
  category = '',
  onEdit,
}: Props) {
  const currencyMode = useCurrencyDisplayMode()
  const [sheetOpen, setSheetOpen] = useState(false)

  const localExpenseRows = useMemo(
    () =>
      sortByAmountDesc(
        expenses.filter((row) => row.transactionType !== 'income'),
      ),
    [expenses],
  )

  // 无本地明细时（如整年）拉一页服务端 Top，仅作卡片预览
  const needRemotePreview = localExpenseRows.length === 0
  const remote = useDailyExpenseRank({
    spaceId,
    dateRange,
    enabled: needRemotePreview,
    category,
  })

  const topRows = useMemo(() => {
    if (localExpenseRows.length > 0) return localExpenseRows.slice(0, 5)
    return remote.items.slice(0, 5)
  }, [localExpenseRows, remote.items])

  const previewLoading = needRemotePreview && remote.isLoading
  const canOpenFull =
    Boolean(String(spaceId ?? '').trim()) &&
    Boolean(dateRange.start && dateRange.end)

  return (
    <>
      <section className={`${DASHBOARD_CARD} px-5 py-4`}>
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-light text-mute-warm">支出排行</p>
          <p className="text-[11px] font-light text-mute-warm-soft">按金额 · Top 5</p>
        </div>

        {previewLoading ? (
          <p className="mt-3 text-sm font-light text-mute-soft">加载中…</p>
        ) : topRows.length === 0 ? (
          <EmptyState
            compact
            illustration="wallet"
            title="该时段暂无支出"
            className="mt-1"
          />
        ) : (
          <ul className="mt-3 divide-y divide-hairline/40">
            {topRows.map((row, index) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 py-3 pl-1.5 text-left transition-opacity active:opacity-70"
                  onClick={() => onEdit(row.id)}
                >
                  <span className="w-6 shrink-0 text-center text-xs font-light tabular-nums text-mute-warm-soft">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-light text-ink">
                      {row.category}
                      {(row.item || row.note)?.trim() ? (
                        <span className="text-mute-soft">
                          {' '}
                          · {(row.item || row.note || '').trim()}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-[11px] font-light tabular-nums text-mute-warm-soft">
                      {formatExpenseTime(row.date, row.time)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-medium tabular-nums text-ink-deep">
                    {formatAmountWithCurrency(
                      row.amount,
                      row.currency,
                      currencyMode,
                    )}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}

        {canOpenFull && (topRows.length > 0 || !previewLoading) ? (
          <button
            type="button"
            className="mt-2 w-full py-2 text-center text-[12px] font-light tracking-wide text-mute transition-opacity active:opacity-70"
            onClick={() => setSheetOpen(true)}
          >
            查看完整排行 &gt;
          </button>
        ) : null}
      </section>

      <DailyExpenseRankSheet
        open={sheetOpen}
        spaceId={spaceId}
        dateRange={dateRange}
        category={category}
        onClose={() => setSheetOpen(false)}
        onEdit={onEdit}
      />
    </>
  )
}
