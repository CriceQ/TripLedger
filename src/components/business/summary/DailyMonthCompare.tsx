/**
 * @file 日常账本 · 近半年月度支出对比柱图
 * @description
 * 选中柱柔灰蓝、未选半透明绿；脚注手账风两行排版，随选中月 soft-enter。
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import EmptyState from '@/components/ui/EmptyState'
import {
  buildMonthCompareRowsInRange,
  type MonthCompareRow,
} from '@/components/business/summary/dailyMonthCompareModel'
import { buildDailyDayInsight } from '@/components/business/summary/dailyMonthInsight'
import type { MoneyMode } from '@/components/business/summary/dailyHeatmapModel'
import { getCategoryColor } from '@/config/theme'
import type { Expense } from '@/types'
import {
  formatAmountWithCurrency,
  type CurrencyDisplayMode,
} from '@/utils/currencyDisplay'
import { isDateInRange, type DateRange } from '@/utils/dailyLedger'

/** 支出选中：柔和深灰蓝 */
const FILL_EXPENSE_SELECTED = '#64748b'
/** 支出未选：马卡龙绿 */
const FILL_EXPENSE_HISTORY = '#bbf7d0'
/** 收入选中：深灰蓝 */
const FILL_INCOME_SELECTED = '#64748b'
/** 收入未选：天蓝（与支出绿区分） */
const FILL_INCOME_HISTORY = '#7dd3fc'
/** 零金额矮柱 */
const FILL_EMPTY = '#f1f5f9'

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
}

/** @description 按全局区间聚合月度柱图；点柱切脚注 */
export default function DailyMonthCompare({
  ledgerExpenses,
  dateRange,
  currencyMode,
  moneyMode = 'expense',
  monthRows = null,
}: Props) {
  const isIncome = moneyMode === 'income'
  const chartRows: ChartRow[] = useMemo(() => {
    const base =
      monthRows && monthRows.length > 0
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
  }, [ledgerExpenses, dateRange, isIncome, monthRows])

  const defaultKey =
    chartRows.find((row) => row.isCurrent)?.key ??
    chartRows[chartRows.length - 1]?.key ??
    ''
  const [selectedKey, setSelectedKey] = useState(defaultKey)

  // 区间变化时跟新默认柱
  useEffect(() => {
    setSelectedKey(defaultKey)
  }, [defaultKey])

  const selected =
    chartRows.find((row) => row.key === selectedKey) ??
    chartRows.find((row) => row.isCurrent)

  const currency = selected?.currency ?? chartRows[0]?.currency ?? 'CNY'

  const monthTip = useMemo(() => {
    if (!selected || isIncome) return null
    const monthRows = ledgerExpenses.filter(
      (row) =>
        isDateInRange(row.date, dateRange) &&
        row.date.slice(0, 7) === selected.key &&
        row.transactionType !== 'income',
    )
    return buildDailyDayInsight(monthRows)
  }, [ledgerExpenses, dateRange, selected, isIncome])

  function formatBarLabel(value: unknown): string {
    const num = typeof value === 'number' ? value : Number(value) || 0
    if (num <= 0) return ''
    return formatAmountWithCurrency(num, currency, currencyMode)
  }

  function cellProps(row: ChartRow): {
    fill: string
    fillOpacity: number
    stroke: string
    strokeWidth: number
  } {
    const picked = row.key === selectedKey
    if (row.amount <= 0) {
      return {
        fill: FILL_EMPTY,
        fillOpacity: 1,
        stroke: '#e2e8f0',
        strokeWidth: 1,
      }
    }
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
      fillOpacity: isIncome ? 0.55 : 0.4,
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
      <div className="h-[190px] w-full select-none outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]">
        <ResponsiveContainer
          width="100%"
          height="100%"
          className="outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]"
        >
          <BarChart
            data={chartRows}
            margin={{ top: 32, right: 12, left: 12, bottom: 4 }}
            barCategoryGap="22%"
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
              padding={{ left: 20, right: 20 }}
              tick={{ fill: '#94a3b8', fontSize: 10 }}
            />
            <YAxis hide domain={[0, 'auto']} />
            <Bar
              dataKey="barValue"
              barSize={24}
              radius={[4, 4, 0, 0]}
              minPointSize={4}
              isAnimationActive={false}
              activeBar={false}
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
                    stroke={style.stroke}
                    strokeWidth={style.strokeWidth}
                    style={{ outline: 'none' }}
                  />
                )
              })}
              <LabelList
                dataKey="amount"
                position="top"
                offset={12}
                fill="#94a3b8"
                fontSize={10}
                formatter={formatBarLabel}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* 收入：单行「10月：总收入 …」；支出：手账风两行 */}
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
