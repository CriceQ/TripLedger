// size-exempt: 日常/旅行共用汇总壳，服务端 bundle 与多洞察视图强相关一体，不宜再拆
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
import { localTodayIso } from '@/components/business/summary/dailyHeatmapModel'
import { formatBaseApprox, sumToBase } from '@/utils/fx'
import EmptyState from '@/components/ui/EmptyState'
import DailyInsightPanel, {
  type DailyInsightView,
} from '@/components/business/summary/DailyInsightPanel'
import DailyMonthTip from '@/components/business/summary/DailyMonthTip'
import SummaryBudget from '@/components/business/summary/SummaryBudget'
import SummaryChart, {
  makeCustomAmountLabel,
} from '@/components/business/summary/SummaryChart'
import { useSummaryExport } from '@/components/business/summary/SummaryExport'
import SummaryHeader, {
  EXPENSE_INSIGHT_OPTIONS,
  INCOME_INSIGHT_OPTIONS,
} from '@/components/business/summary/SummaryHeader'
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
import {
  allowsDayCharts,
  dailyBalanceTitle,
  dailyDayHero,
  dailyWeekHero,
  formatWeekSpanLabel,
  sumIsoMapInRange,
  dailyIncomeTitle,
  rangeThisYear,
  type DateRange,
} from '@/utils/dailyLedger'
import type { MonthCompareRow } from '@/components/business/summary/dailyMonthCompareModel'
import type { DailyServerChartBundle } from '@/utils/dailyStatsSummary'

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
  /** 日常热力图：按日筛选 ISO；空 = 未筛（由 TripDetail 顶层持有） */
  selectedDay?: string
  onSelectDay?: (isoDay: string) => void
  /** 按日视图内的日 / 周 */
  dayGrain?: 'day' | 'week'
  onDayGrainChange?: (grain: 'day' | 'week') => void
  /** 按周柱选中的起止日；空 = 未点周 */
  selectedWeekStart?: string
  selectedWeekEnd?: string
  /** start 空串表示清除 */
  onSelectWeek?: (start: string, end: string) => void
  /** 按日|月度|构成：由父级控制，跨 Tab 保持 */
  insightView?: DailyInsightView
  onInsightViewChange?: (view: DailyInsightView) => void
  /**
   * 全局时间范围：日常图表/流水的唯一聚合边界。
   * 日常首页必传；未传时回落本月（兼容旧调用）。
   */
  dateRange?: DateRange
  /** 服务端聚合图表包（日常统计 Tab）；有则优先于本地 groupBy */
  serverBundle?: DailyServerChartBundle | null
  /** 月度对比的独立 6/12 月聚合；不传则沿用 serverBundle 区间 */
  trendMonthRows?: MonthCompareRow[] | null
  monthHighlightKey?: string
  /** 月度柱选中的 YYYY-MM，只驱动支出排行，不改大盘 */
  onSelectMonth?: (monthKey: string) => void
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
  dayGrain,
  onDayGrainChange,
  selectedWeekStart = '',
  selectedWeekEnd = '',
  onSelectWeek,
  insightView: insightViewProp,
  onInsightViewChange,
  dateRange: dateRangeProp,
  serverBundle = null,
  trendMonthRows,
  monthHighlightKey = '',
  onSelectMonth,
}: SummaryProps) {
  // 仅作初始值；页内 cycle 不写 localStorage，退出再进仍用设置默认
  const [viewMode, setViewMode] = useState<ViewMode>(() => loadDefaultChartType())
  /** 非受控兜底；日常详情由父级传入 insightView */
  const [insightViewLocal, setInsightViewLocal] =
    useState<DailyInsightView>('pie')
  const insightView = insightViewProp ?? insightViewLocal
  function setInsightView(next: DailyInsightView) {
    if (onInsightViewChange) onInsightViewChange(next)
    else setInsightViewLocal(next)
  }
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
  const useServer = Boolean(serverBundle) && isDailySpace
  const showDailyBalance =
    isDailySpace &&
    isLedgerAll &&
    (useServer || Boolean(dailyPrimary))
  const showDailyIncomeHero =
    isDailySpace &&
    txFilter === 'income' &&
    isCategoryAll &&
    (useServer || Boolean(primary))
  // 服务端笔数优先；旧服务端无 count 时回落本地明细
  const totalCount = (() => {
    if (!useServer || !serverBundle) {
      return showDailyBalance
        ? (dailyPrimary?.count ?? 0)
        : (primary?.count ?? visible.length)
    }
    if (txFilter === 'income') {
      return serverBundle.incomeCount || visible.length
    }
    if (txFilter === 'expense') {
      return serverBundle.expenseCount || visible.length
    }
    const all =
      serverBundle.totalCount ||
      serverBundle.expenseCount + serverBundle.incomeCount
    return all || visible.length
  })()
  const amount = useServer
    ? txFilter === 'income'
      ? (serverBundle?.incomeTotal ?? 0)
      : (serverBundle?.expenseTotal ?? 0)
    : (primary?.total ?? 0)
  const primaryCurrency =
    (useServer
      ? serverBundle?.currency
      : showDailyBalance
        ? dailyPrimary?.currency
        : primary?.currency) ?? 'CNY'
  const amountText = formatAmountWithCurrency(amount, primaryCurrency, currencyMode)
  const rangeBalance = useServer
    ? (serverBundle?.balance ?? 0)
    : (dailyPrimary?.balance ?? 0)
  const rangeIncome = useServer
    ? (serverBundle?.incomeTotal ?? 0)
    : (dailyPrimary?.incomeTotal ?? 0)
  const rangeExpense = useServer
    ? (serverBundle?.expenseTotal ?? 0)
    : (dailyPrimary?.expenseTotal ?? 0)
  const categories = primary?.byCategory ?? []

  /** 构成图口径：收入 Tab 用收入；全部/支出用支出（全部不把收入混进环） */
  const moneyMode = txFilter === 'income' ? 'income' : 'expense'
  const moneyCompose = useMemo(() => {
    if (!isDailySpace || !isCategoryAll) return null
    if (serverBundle) {
      const rows =
        moneyMode === 'income'
          ? serverBundle.incomeBreakdown
          : serverBundle.expenseBreakdown
      const total =
        moneyMode === 'income'
          ? serverBundle.incomeTotal
          : serverBundle.expenseTotal
      return {
        total,
        currency: serverBundle.currency,
        rows,
      }
    }
    const source =
      moneyMode === 'income'
        ? filterByTransactionType(expenses, 'income')
        : txFilter === 'expense'
          ? visible
          : filterByTransactionType(expenses, 'expense')
    const scoped = subCategory
      ? source.filter((row) => row.category === subCategory)
      : source
    const summary = summarize(scoped, moneyMode)[0]
    return {
      total: summary?.total ?? 0,
      currency: summary?.currency ?? 'CNY',
      rows: summary?.byCategory ?? [],
    }
  }, [
    isDailySpace,
    isCategoryAll,
    moneyMode,
    txFilter,
    visible,
    expenses,
    subCategory,
    serverBundle,
  ])

  /** 全局区间：图表聚合最高优先级边界 */
  const dateRange = dateRangeProp ?? rangeThisYear()
  /** 跨度 >31 天禁止按日（防卡死） */
  const dayChartsOk = allowsDayCharts(dateRange)
  /** 日常 + 细分类「全部」：构成/按日/月度单槽（含收入 Tab） */
  const showDailyComposition = isDailySpace && isCategoryAll
  /**
   * 收入或长区间：无按日，强制回月度（收入回构成）。
   * 渲染前兜底，避免分段控件 value 越界。
   */
  const safeInsightView: DailyInsightView =
    (moneyMode === 'income' || !dayChartsOk) && insightView === 'day'
      ? moneyMode === 'income'
        ? 'pie'
        : 'month'
      : insightView
  /** 点中某一周才改大盘；未点则保持区间 */
  const pinnedWeek =
    showDailyBalance &&
    safeInsightView === 'day' &&
    selectedWeekStart &&
    selectedWeekEnd
      ? { start: selectedWeekStart, end: selectedWeekEnd }
      : null
  /** 点中某一天才改大盘；默认空 = 区间结余 */
  const pinnedDay =
    !pinnedWeek &&
    showDailyBalance &&
    safeInsightView === 'day' &&
    selectedDay
      ? selectedDay
      : ''
  const daySlice = useMemo(() => {
    const weekFrom = pinnedWeek
      ? pinnedWeek.start > dateRange.start
        ? pinnedWeek.start
        : dateRange.start
      : ''
    const weekTo = pinnedWeek
      ? pinnedWeek.end < dateRange.end
        ? pinnedWeek.end
        : dateRange.end
      : ''
    if (pinnedWeek && serverBundle && (serverBundle.heatExpense || serverBundle.heatIncome)) {
      const income = sumIsoMapInRange(
        serverBundle.heatIncome?.byDay,
        weekFrom,
        weekTo,
      )
      const expense = sumIsoMapInRange(
        serverBundle.heatExpense?.byDay,
        weekFrom,
        weekTo,
      )
      return { income, expense, balance: income - expense }
    }
    if (pinnedWeek) {
      const rows = expenses.filter((row) => {
        const day = row.date.slice(0, 10)
        return day >= weekFrom && day <= weekTo
      })
      const income =
        sumToBase(filterByTransactionType(rows, 'income'), baseCurrency, rates) ?? 0
      const expense =
        sumToBase(filterByTransactionType(rows, 'expense'), baseCurrency, rates) ?? 0
      return { income, expense, balance: income - expense }
    }
    if (!pinnedDay) return null
    if (serverBundle && (serverBundle.heatExpense || serverBundle.heatIncome)) {
      const income = serverBundle.heatIncome?.byDay[pinnedDay] ?? 0
      const expense = serverBundle.heatExpense?.byDay[pinnedDay] ?? 0
      return { income, expense, balance: income - expense }
    }
    const rows = expenses.filter((row) => row.date.slice(0, 10) === pinnedDay)
    const income =
      sumToBase(filterByTransactionType(rows, 'income'), baseCurrency, rates) ?? 0
    const expense =
      sumToBase(filterByTransactionType(rows, 'expense'), baseCurrency, rates) ?? 0
    return { income, expense, balance: income - expense }
  }, [pinnedWeek, pinnedDay, serverBundle, expenses, baseCurrency, rates, dateRange])
  const dayHero = daySlice
    ? pinnedWeek
      ? dailyWeekHero(
          daySlice.income,
          daySlice.expense,
          pinnedWeek.start,
          localTodayIso(),
        )
      : dailyDayHero(pinnedDay, daySlice.income, daySlice.expense)
    : null
  const balanceAmount = dayHero?.amount ?? rangeBalance
  const balanceText = formatAmountWithCurrency(
    balanceAmount,
    primaryCurrency,
    currencyMode,
  )
  const incomeText = formatAmountWithCurrency(
    daySlice?.income ?? rangeIncome,
    primaryCurrency,
    currencyMode,
  )
  const expenseText = formatAmountWithCurrency(
    daySlice?.expense ?? rangeExpense,
    primaryCurrency,
    currencyMode,
  )
  const balanceNegative = balanceAmount < 0

  // 长区间时强制离开按日 → 月度
  useEffect(() => {
    if (dayChartsOk) return
    if (insightView === 'day') {
      setInsightView('month')
    }
  }, [dayChartsOk, insightView])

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
      filterByTransactionType(
        visible,
        moneyMode === 'income' ? 'income' : 'expense',
      ),
      baseCurrency,
      rates,
    )
    if (total == null) return null
    return formatBaseApprox(total, baseCurrency, currencyMode)
  }, [visible, baseCurrency, rates, currencyMode, showDailyBalance, moneyMode])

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

  const serverHasMoney =
    useServer &&
    ((serverBundle?.expenseTotal ?? 0) > 0 ||
      (serverBundle?.incomeTotal ?? 0) > 0)

  if (isLedgerAll && expenses.length === 0 && !serverHasMoney) {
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
    return (
      <EmptyState
        illustration="leaf"
        title="这里空空如也"
        hint="当前筛选没有记录，换个条件或去记一笔吧"
      />
    )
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
          insightView={showDailyComposition ? safeInsightView : undefined}
          insightOptions={
            moneyMode === 'income' || !dayChartsOk
              ? INCOME_INSIGHT_OPTIONS
              : EXPENSE_INSIGHT_OPTIONS
          }
          onInsightViewChange={
            showDailyComposition
              ? (next) => {
                  setInsightView(next)
                  // 离开按日：清空选中日，大盘回到区间结余
                  if (next !== 'day') {
                    onSelectDay?.('')
                    onSelectWeek?.('', '')
                    onDayGrainChange?.('day')
                  }
                }
              : undefined
          }
          titleOverride={
            showDailyBalance
              ? (dayHero?.title ?? dailyBalanceTitle(dateRange))
              : showDailyIncomeHero
                ? dailyIncomeTitle(dateRange)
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
                <div key={dayHero?.title ?? 'range'} className="hero-fade">
                  {/* 正负都保持柔和：负数深灰蓝，不用刺眼大红 */}
                  <p
                    className={`text-3xl font-medium tracking-tight tabular-nums ${
                      balanceNegative ? 'text-[#4a5568]' : 'text-ink-deep'
                    }`}
                  >
                    {balanceText}
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-light tabular-nums text-mute">
                    {pinnedWeek ? (
                      <span>
                        {formatWeekSpanLabel(pinnedWeek.start, pinnedWeek.end)}
                      </span>
                    ) : null}
                    <span>收入 {incomeText}</span>
                    <span>支出 {expenseText}</span>
                  </p>
                </div>
              ) : (
                <p
                  className={`text-4xl font-medium tracking-tight tabular-nums ${
                    showDailyIncomeHero
                      ? 'text-emerald-700/70'
                      : 'text-ink-deep'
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
                    ? 'text-[#4a5568]'
                    : showDailyIncomeHero
                      ? 'text-emerald-700/70'
                      : 'text-ink-deep'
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

          {showDailyComposition ? (
            <DailyInsightPanel
              view={safeInsightView}
              rows={moneyCompose?.rows ?? []}
              total={moneyCompose?.total ?? 0}
              currency={moneyCompose?.currency ?? primaryCurrency}
              currencyMode={currencyMode}
              onSelectCategory={onSelectCategory}
              expenses={
                moneyMode === 'income'
                  ? filterByTransactionType(expenses, 'income')
                  : filterByTransactionType(expenses, 'expense')
              }
              ledgerExpenses={
                // 与流水同一套区间账单，禁止再用未过滤全量
                expenses
              }
              dateRange={dateRange}
              selectedDay={selectedDay}
              onSelectDay={onSelectDay ?? (() => undefined)}
              dayGrain={dayGrain}
              onDayGrainChange={onDayGrainChange}
              selectedWeekStart={selectedWeekStart}
              onSelectWeek={onSelectWeek}
              moneyMode={moneyMode}
              serverMonthRows={serverBundle?.monthRows ?? null}
              trendMonthRows={trendMonthRows}
              monthHighlightKey={monthHighlightKey}
              onSelectMonth={onSelectMonth}
              serverHeatData={
                moneyMode === 'income'
                  ? (serverBundle?.heatIncome ?? null)
                  : (serverBundle?.heatExpense ?? null)
              }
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

          {/* 按日/月度自带脚注，构成才挂 tip */}
          {showDailyTip &&
          safeInsightView !== 'month' &&
          safeInsightView !== 'day' ? (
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
