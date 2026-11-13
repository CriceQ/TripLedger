// size-exempt: 月度柱图选中态与汇总联动一体，强相关不宜再拆
/**
 * @file 日常账本 · 月度支出对比柱图
 * @description
 * 纤细柱 + 脚注详情；柱顶不标金额，避免 12 月挤成一团。
 * 选中柱柔灰蓝、未选半透明绿。
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import EmptyState from '@/components/ui/EmptyState'
import {
  buildMonthCompareRowsInRange,
  type MonthCompareRow,
} from '@/components/business/summary/dailyMonthCompareModel'
import { formatDayAxisTick } from '@/components/business/summary/dailyDayCompareModel'
import { buildDailyDayInsight } from '@/components/business/summary/dailyMonthInsight'
import type { MoneyMode } from '@/components/business/summary/dailyHeatmapModel'
import { getCategoryColor } from '@/config/theme'
import type { Expense } from '@/types'
import {
  formatAmountWithCurrency,
  type CurrencyDisplayMode,
} from '@/utils/currencyDisplay'
import { isDateInRange, type DateRange } from '@/utils/dailyLedger'

/** 支出选中：与「每日」柱图一致的主体深绿 */
const FILL_EXPENSE_SELECTED = '#059669'
/** 支出未选：浅薄荷绿 */
const FILL_EXPENSE_HISTORY = '#bbf7d0'
/** 收入选中：清透天蓝（避免死黑） */
const FILL_INCOME_SELECTED = '#0ea5e9'
/** 收入未选：淡天蓝 */
const FILL_INCOME_HISTORY = '#bae6fd'

type ChartRow = {
  key: string
  label: string
  amount: number
  barValue: number
  expenseTotal: number
  incomeTotal: number
  currency: string
  isCurrent: boolean
}

type Props = {
  /** 已按全局 dateRange 过滤的账单 */
  ledgerExpenses: Expense[]
  /** 全局时间范围：月度聚合的唯一边界 */
  dateRange: DateRange
  currencyMode: CurrencyDisplayMode
  moneyMode?: MoneyMode
  /** 服务端月度行（优先于本地 ledgerExpenses 聚合） */
  monthRows?: MonthCompareRow[] | null
  /** 为真时只用传入的月行，不用当前筛选明细凑成一根柱 */
  useProvidedMonths?: boolean
  /** 默认高亮的 YYYY-MM，单月筛选即该月 */
  highlightKey?: string
  /** 选中柱变化（含默认高亮），供下方支出排行跟着走 */
  onMonthChange?: (monthKey: string) => void
}

/** @description 按全局区间聚合月度柱图；点柱切脚注，柱顶无金额标签 */
export default function DailyMonthCompare({
  ledgerExpenses,
  dateRange,
  currencyMode,
  moneyMode = 'expense',
  monthRows = null,
  useProvidedMonths = false,
  highlightKey = '',
  onMonthChange,
}: Props) {
  const isIncome = moneyMode === 'income'
  const chartRows: ChartRow[] = useMemo(() => {
    const base = useProvidedMonths
      ? (monthRows ?? [])
      : monthRows && monthRows.length > 0
        ? monthRows
        : buildMonthCompareRowsInRange(ledgerExpenses, dateRange)
    const amounts = base.map((row) =>
      isIncome ? row.incomeTotal : row.expenseTotal,
    )
    const maxAmount = Math.max(...amounts, 0)
    const stub = maxAmount > 0 ? Math.max(maxAmount * 0.04, 1) : 1
    return base.map((row: MonthCompareRow) => {
      const amount = isIncome ? row.incomeTotal : row.expenseTotal
      return {
        key: row.key,
        label: row.label,
        amount,
        barValue: amount > 0 ? amount : stub,
        expenseTotal: row.expenseTotal,
        incomeTotal: row.incomeTotal,
        currency: row.currency,
        isCurrent: row.isCurrent,
      }
    })
  }, [ledgerExpenses, dateRange, isIncome, monthRows, useProvidedMonths])

  const defaultKey =
    (highlightKey && chartRows.some((row) => row.key === highlightKey)
      ? highlightKey
      : '') ||
    chartRows.find((row) => row.isCurrent)?.key ||
    chartRows[chartRows.length - 1]?.key ||
    ''
  const [selectedKey, setSelectedKey] = useState(defaultKey)

  // 区间变化时跟新默认柱
  useEffect(() => {
    setSelectedKey(defaultKey)
  }, [defaultKey])

  useEffect(() => {
    if (!selectedKey) return
    onMonthChange?.(selectedKey)
  }, [selectedKey, onMonthChange])

  const selected =
    chartRows.find((row) => row.key === selectedKey) ??
    chartRows.find((row) => row.isCurrent)

  const monthTip = useMemo(() => {
    if (!selected || isIncome) return null
    const monthRowsScoped = ledgerExpenses.filter(
      (row) =>
        isDateInRange(row.date, dateRange) &&
        row.date.slice(0, 7) === selected.key &&
        row.transactionType !== 'income',
    )
    return buildDailyDayInsight(monthRowsScoped)
  }, [ledgerExpenses, dateRange, selected, isIncome])

  function cellProps(row: ChartRow): {
    fill: string
    fillOpacity: number
    stroke: string
    strokeWidth: number
  } {
    const picked = row.key === selectedKey
    if (picked) {
      return {
        fill: isIncome ? FILL_INCOME_SELECTED : FILL_EXPENSE_SELECTED,
        fillOpacity: 1,
        stroke: 'none',
        strokeWidth: 0,
      }
    }
    return {
      fill: isIncome ? FILL_INCOME_HISTORY : FILL_EXPENSE_HISTORY,
      fillOpacity: 0.9,
      stroke: 'none',
      strokeWidth: 0,
    }
  }

  return (
    <div
      className="daily-month-chart space-y-3 outline-none focus:outline-none"
      data-summary-interactive
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
    >
      <div className="h-[176px] w-full select-none outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]">
        <ResponsiveContainer
          width="100%"
          height="100%"
          className="outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]"
        >
          <BarChart
            data={chartRows}
            margin={{ top: 8, right: 4, left: 0, bottom: 4 }}
            barCategoryGap="18%"
          >
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 3"
              stroke="#f1f5f9"
            />
            <XAxis
              dataKey="label"
              axisLine={{ stroke: '#e5e7eb' }}
              tickLine={false}
              interval={0}
              padding={{ left: 4, right: 4 }}
              tick={{ fill: '#cbd5e1', fontSize: 10 }}
            />
            <YAxis
              width={32}
              axisLine={false}
              tickLine={false}
              domain={[0, 'auto']}
              tick={{ fill: '#cbd5e1', fontSize: 10 }}
              tickFormatter={formatDayAxisTick}
            />
            <Bar
              dataKey="barValue"
              maxBarSize={28}
              radius={[3, 3, 0, 0]}
              minPointSize={4}
              isAnimationActive={false}
              // 彻底关闭 Recharts 默认激活高亮（黑框 / 死黑柱）
              activeBar={false}
              background={false}
              onClick={(data) => {
                const payload = (data as { payload?: ChartRow })?.payload
                if (payload?.key) setSelectedKey(payload.key)
              }}
            >
              {chartRows.map((row) => {
                const style = cellProps(row)
                return (
                  <Cell
                    key={row.key}
                    fill={style.fill}
                    fillOpacity={style.fillOpacity}
                    stroke="none"
                    strokeWidth={0}
                    style={{ outline: 'none', stroke: 'none' }}
                  />
                )
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* 收入：单行；支出：手账风两行（金额只在脚注，不堆柱顶） */}
      {selected ? (
        isIncome ? (
          <p
            key={selected.key}
            className="soft-enter text-center text-sm font-medium tabular-nums tracking-tight text-ink-deep"
          >
            {selected.label}：总收入{' '}
            {formatAmountWithCurrency(
              selected.incomeTotal,
              selected.currency,
              currencyMode,
            )}
          </p>
        ) : (
          <div
            key={selected.key}
            className="soft-enter flex flex-col items-center gap-1 text-center"
          >
            <p className="text-sm font-medium tabular-nums tracking-tight text-ink-deep">
              {selected.label}总支出{' '}
              {formatAmountWithCurrency(
                selected.expenseTotal,
                selected.currency,
                currencyMode,
              )}
            </p>
            <p className="flex flex-wrap items-center justify-center gap-x-1.5 text-[11px] font-light tabular-nums text-mute">
              <span>
                收入{' '}
                {formatAmountWithCurrency(
                  selected.incomeTotal,
                  selected.currency,
                  currencyMode,
                )}
              </span>
              {monthTip?.kind === 'solo' ? (
                <>
                  <span aria-hidden className="text-mute">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: getCategoryColor(monthTip.topCategory),
                      }}
                      aria-hidden
                    />
                    <span>
                      {monthTip.topCategory}{' '}
                      {formatAmountWithCurrency(
                        monthTip.total,
                        monthTip.currency,
                        currencyMode,
                      )}
                    </span>
                  </span>
                </>
              ) : null}
            </p>
          </div>
        )
      ) : (
        <EmptyState
          compact
          illustration="calendar"
          title="这段时间还很安静"
          hint="该时间范围暂无记账"
        />
      )}
    </div>
  )
}
