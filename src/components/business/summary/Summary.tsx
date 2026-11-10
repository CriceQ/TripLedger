/**
 * @file 足迹页支出汇总卡（外壳）
 * @description
 * 厚卡纸仪表盘：list / pie / line 循环切换。
 * 预算 / 图表 / 长按导出已拆至同目录子模块；本文件只组合状态与布局。
 */
import { useEffect, useMemo, useState } from 'react'
import { loadDefaultChartType } from '@/lib/storage'
import type { Expense } from '@/types'
import { getCategoryColor } from '@/config/theme'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useCurrentSpace } from '@/hooks/useCurrentSpace'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import {
  currencyLabel,
  formatAmountWithCurrency,
} from '@/utils/currencyDisplay'
import { formatBaseApprox, sumToBase } from '@/utils/fx'
import DailyInsightPanel, {
  type DailyInsightView,
} from '@/components/business/summary/DailyInsightPanel'
import DailyMonthTip from '@/components/business/summary/DailyMonthTip'
import SummaryBudget from '@/components/business/summary/SummaryBudget'
import SummaryChart, {
  makeCustomAmountLabel,
} from '@/components/business/summary/SummaryChart'
import { useSummaryExport } from '@/components/business/summary/SummaryExport'
import SummaryHeader from '@/components/business/summary/SummaryHeader'
import SummaryListView from '@/components/business/summary/SummaryListView'
import { useSummaryBudget } from '@/components/business/summary/useSummaryBudget'
import { shouldShowDailyMonthInsight } from '@/components/business/summary/dailyMonthInsight'
import {
  DASHBOARD_CARD,
  VIEW_ORDER,
  filterByTransactionType,
  summarize,
  summarizeDailyMoney,
  type ViewMode,
} from '@/components/business/summary/summaryModel'

type SummaryProps = {
  tripName: string
  expenses: Expense[]
  /** 账本全部账单：日常月度小结用来找上月同名行程 */
  ledgerExpenses?: Expense[]
  /** 正数预算（基准币）；无预算不展示进度条 */
  budget?: number | null
  /** 细分类；空串 = 该层「全部」 */
  selectedCategory: string
  /**
   * 日常一级筛选：'' | expense | income。
   * 旅行页不传；与 selectedCategory 组成双层过滤。
   */
  transactionFilter?: '' | 'expense' | 'income'
  onSelectCategory: (category: string) => void
  /** 日常热力图：按日筛选 ISO；空 = 未筛 */
  selectedDay?: string
  onSelectDay?: (isoDay: string) => void
}

export default function Summary({
  tripName,
  expenses,
  ledgerExpenses = [],
  budget = null,
  selectedCategory,
  transactionFilter = '',
  onSelectCategory,
  selectedDay = '',
  onSelectDay,
}: SummaryProps) {
  // 仅作初始值；页内 cycle 不写 localStorage，退出再进仍用设置默认
  const [viewMode, setViewMode] = useState<ViewMode>(() => loadDefaultChartType())
  /** 日常：默认环形构成；与日历热力图单槽互斥 */
  const [insightView, setInsightView] = useState<DailyInsightView>('pie')
  const currencyMode = useCurrencyDisplayMode()
  const { currentSpace } = useCurrentSpace()
  const isDailySpace = currentSpace?.spaceType === 'daily'
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()
  const { summaryRef, pressing, sectionProps, previewModal } = useSummaryExport()

  // 兼容旧调用：selectedCategory 直接传 expense/income 时当一级筛选
  const txFilter =
    transactionFilter ||
    (selectedCategory === 'expense' || selectedCategory === 'income'
      ? selectedCategory
      : '')
  const subCategory =
    selectedCategory === 'expense' || selectedCategory === 'income'
      ? ''
      : selectedCategory

  const visible = useMemo(() => {
    let rows = expenses
    if (txFilter === 'expense' || txFilter === 'income') {
      rows = filterByTransactionType(rows, txFilter)
    }
    if (subCategory) {
      rows = rows.filter((expense) => expense.category === subCategory)
    }
    return rows
  }, [expenses, txFilter, subCategory])

  // 收入层聚合收入；其余默认支出；日常双层都「全部」另算结余
  const summarizeMode = txFilter === 'income' ? 'income' : 'expense'
  const summaries = useMemo(
    () => summarize(visible, summarizeMode),
    [visible, summarizeMode],
  )
  const dailyMoney = useMemo(
    () => (isDailySpace ? summarizeDailyMoney(visible) : []),
    [isDailySpace, visible],
  )
  const primary = summaries[0]
  const dailyPrimary = dailyMoney[0]
  /** 细分类为「全部」：可切图表 */
  const isCategoryAll = !subCategory
  /** 一级+二级都「全部」：日常结余 */
  const isLedgerAll = !txFilter && !subCategory
  const showDailyBalance = isDailySpace && isLedgerAll && Boolean(dailyPrimary)
  const showDailyIncomeHero =
    isDailySpace && txFilter === 'income' && isCategoryAll && Boolean(primary)
  const totalCount = showDailyBalance
    ? (dailyPrimary?.count ?? 0)
    : (primary?.count ?? visible.length)
  const amount = primary?.total ?? 0
  const primaryCurrency =
    (showDailyBalance ? dailyPrimary?.currency : primary?.currency) ?? 'CNY'
  const amountText = formatAmountWithCurrency(amount, primaryCurrency, currencyMode)
  const balanceText = formatAmountWithCurrency(
    dailyPrimary?.balance ?? 0,
    primaryCurrency,
    currencyMode,
  )
  const incomeText = formatAmountWithCurrency(
    dailyPrimary?.incomeTotal ?? 0,
    primaryCurrency,
    currencyMode,
  )
  const expenseText = formatAmountWithCurrency(
    dailyPrimary?.expenseTotal ?? 0,
    primaryCurrency,
    currencyMode,
  )
  const balanceNegative = (dailyPrimary?.balance ?? 0) < 0
  const categories = primary?.byCategory ?? []

  // 日常「支出构成」：始终按支出账单聚合（全部 Tab 下也不把收入算进环）
  const expenseCompose = useMemo(() => {
    if (!isDailySpace) return null
    const source =
      txFilter === 'income'
        ? []
        : txFilter === 'expense'
          ? visible
          : filterByTransactionType(expenses, 'expense')
    const scoped = subCategory
      ? source.filter((row) => row.category === subCategory)
      : source
    const summary = summarize(scoped, 'expense')[0]
    if (!summary || summary.total <= 0) return null
    return {
      total: summary.total,
      currency: summary.currency,
      rows: summary.byCategory,
    }
  }, [isDailySpace, txFilter, visible, expenses, subCategory])

  /** 日常 + 细分类全部 + 非收入层 → 微信风环形 + 进度条 */
  const showDailyComposition =
    isDailySpace && isCategoryAll && txFilter !== 'income' && Boolean(expenseCompose)

  const chartAmountLabel = useMemo(
    () => makeCustomAmountLabel(primaryCurrency, currencyMode),
    [primaryCurrency, currencyMode],
  )

  const budgetMeta = useSummaryBudget({
    isAll: isCategoryAll && txFilter !== 'income',
    budget,
    // 预算只看支出，收入不占预算额度
    expenses: filterByTransactionType(expenses, 'expense'),
    baseCurrency,
    rates,
  })

  /** 有外币且汇率齐全时，底部显示折算合计（日常全部按结余口径：收入−支出） */
  const baseTotalHint = useMemo(() => {
    const hasForeign = visible.some(
      (row) => row.currency.trim().toUpperCase() !== baseCurrency.trim().toUpperCase(),
    )
    if (!hasForeign) return null
    if (showDailyBalance) {
      const incomeBase = sumToBase(
        filterByTransactionType(visible, 'income'),
        baseCurrency,
        rates,
      )
      const expenseBase = sumToBase(
        filterByTransactionType(visible, 'expense'),
        baseCurrency,
        rates,
      )
      if (incomeBase == null || expenseBase == null) return null
      return formatBaseApprox(incomeBase - expenseBase, baseCurrency, currencyMode)
    }
    const total = sumToBase(
      filterByTransactionType(visible, 'expense'),
      baseCurrency,
      rates,
    )
    if (total == null) return null
    return formatBaseApprox(total, baseCurrency, currencyMode)
  }, [visible, baseCurrency, rates, currencyMode, showDailyBalance])

  // 切到具体细分类时图表无意义，强制回到文字列表，并隐藏切换钮
  useEffect(() => {
    if (subCategory) setViewMode('list')
  }, [subCategory])

  /** 饼图 / 折线图共用：按分类聚合的主币种数据 */
  const categoryChartData = useMemo(
    () =>
      categories.map((row) => ({
        name: row.category,
        category: row.category,
        amount: row.total,
        value: row.total,
        fill: getCategoryColor(row.category),
      })),
    [categories],
  )

  const showDailyTip =
    isLedgerAll && shouldShowDailyMonthInsight(tripName)

  if (isLedgerAll && expenses.length === 0) {
    // 日常空账仍给一句小结；旅行空账保持原提示
    if (showDailyTip) {
      return (
        <section className={`${DASHBOARD_CARD} px-5 py-4`}>
          <DailyMonthTip
            tripName={tripName}
            expenses={expenses}
            ledgerExpenses={ledgerExpenses}
            selectedDay={selectedDay}
          />
        </section>
      )
    }
    return <p className="text-sm font-light text-[#9ca3af]">当前筛选没有记录</p>
  }

  function cycleViewMode() {
    const index = VIEW_ORDER.indexOf(viewMode)
    setViewMode(VIEW_ORDER[(index + 1) % VIEW_ORDER.length])
  }

  const showHero = viewMode === 'list'

  return (
    <>
      <section
        ref={summaryRef}
        className={`touch-callout-none ${DASHBOARD_CARD} px-5 py-4 transition-[min-height,transform] duration-200 ${
          pressing ? 'scale-[0.98]' : 'scale-100'
        }`}
        {...sectionProps}
      >
        <SummaryHeader
          selectedCategory={selectedCategory}
          totalCount={totalCount}
          isAll={isCategoryAll}
          viewMode={viewMode}
          onCycleViewMode={cycleViewMode}
          /** 日常构成视图固定单槽，隐藏 list/pie/line 切换 */
          hideViewToggle={showDailyComposition}
          insightView={showDailyComposition ? insightView : undefined}
          onInsightViewChange={
            showDailyComposition
              ? (next) => {
                  setInsightView(next)
                  // 离开日历时清掉按日筛选，避免列表仍被锁在某天
                  if (next === 'pie' && selectedDay && onSelectDay) {
                    onSelectDay(selectedDay)
                  }
                }
              : undefined
          }
          titleOverride={
            showDailyBalance
              ? '本月结余'
              : showDailyIncomeHero
                ? '总收入'
                : txFilter === 'expense' && isCategoryAll
                  ? '总支出'
                  : subCategory
                    ? subCategory
                    : undefined
          }
        />

        {/* key 强制重挂载 + soft-enter：文字/环/折线切换统一轻浮上场 */}
        <div
          key={showDailyComposition ? 'daily-compose' : viewMode}
          className="soft-enter"
        >
          {/* 日常「全部」：大数字结余 + 小字收入/支出；旅行保持总支出 */}
          {showHero || showDailyComposition ? (
            <div className="mt-2">
              {showDailyBalance ? (
                <>
                  <p
                    className={`text-4xl font-medium tracking-tight tabular-nums ${
                      balanceNegative ? 'text-[#ef4444]' : 'text-[#1e293b]'
                    }`}
                  >
                    {balanceText}
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-light tabular-nums text-[#94a3b8]">
                    <span>收入 {incomeText}</span>
                    <span>支出 {expenseText}</span>
                  </p>
                </>
              ) : (
                <p
                  className={`text-4xl font-medium tracking-tight tabular-nums ${
                    showDailyIncomeHero
                      ? 'text-emerald-700/70'
                      : 'text-[#1e293b]'
                  }`}
                >
                  {amountText}
                </p>
              )}
            </div>
          ) : viewMode === 'pie' || viewMode === 'line' ? (
            <div className="mt-2">
              <p
                className={`text-xl font-medium leading-none tabular-nums tracking-tight ${
                  showDailyBalance && balanceNegative
                    ? 'text-[#ef4444]'
                    : showDailyIncomeHero
                      ? 'text-emerald-700/70'
                      : 'text-[#1e293b]'
                }`}
              >
                {showDailyBalance ? balanceText : amountText}
              </p>
            </div>
          ) : null}

          {/* 预算条：挂在金额下、图表上，三种视图常驻 */}
          {budgetMeta ? (
            <SummaryBudget
              budgetMeta={budgetMeta}
              showHero={showHero || showDailyComposition}
              baseCurrency={baseCurrency}
              currencyMode={currencyMode}
            />
          ) : null}

          {showDailyComposition && expenseCompose ? (
            <DailyInsightPanel
              view={insightView}
              rows={expenseCompose.rows}
              total={expenseCompose.total}
              currency={expenseCompose.currency}
              currencyMode={currencyMode}
              onSelectCategory={onSelectCategory}
              expenses={expenses}
              selectedDay={selectedDay}
              onSelectDay={onSelectDay ?? (() => undefined)}
            />
          ) : (
            <>
              {showHero ? (
                <SummaryListView
                  summaries={summaries}
                  categories={categories}
                  primaryCurrency={primaryCurrency}
                  currencyMode={currencyMode}
                  isAll={isCategoryAll}
                  totalCount={totalCount}
                />
              ) : null}

              <SummaryChart
                viewMode={viewMode}
                categoryChartData={categoryChartData}
                primaryCurrency={primaryCurrency}
                currencyMode={currencyMode}
                isAll={isCategoryAll}
                onSelectCategory={onSelectCategory}
                chartAmountLabel={chartAmountLabel}
              />
            </>
          )}

          {baseTotalHint ? (
            <p className="mt-3 text-[10px] font-light tabular-nums text-gray-400">
              折合{currencyLabel(baseCurrency, currencyMode)}共计 {baseTotalHint}
            </p>
          ) : null}

          {showDailyTip ? (
            <div className="mt-3">
              <DailyMonthTip
                tripName={tripName}
                expenses={expenses}
                ledgerExpenses={ledgerExpenses}
                selectedDay={selectedDay}
              />
            </div>
          ) : null}
        </div>
      </section>

      {previewModal}
    </>
  )
}
