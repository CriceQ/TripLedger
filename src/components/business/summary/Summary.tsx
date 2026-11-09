/**
 * @file 足迹页支出汇总卡（外壳）
 * @description
 * 厚卡纸仪表盘：list / pie / line 循环切换。
 * 预算 / 图表 / 长按导出已拆至同目录子模块；本文件只组合状态与布局。
 */
import { useEffect, useMemo, useState } from 'react'
import { loadDefaultChartType, type ExpenseSortBy } from '@/lib/storage'
import type { Expense } from '@/types'
import { getCategoryColor } from '@/config/theme'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import {
  currencyLabel,
  formatAmountWithCurrency,
} from '@/utils/currencyDisplay'
import { formatBaseApprox, sumToBase } from '@/utils/fx'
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
  summarize,
  type ViewMode,
} from '@/components/business/summary/summaryModel'

type SummaryProps = {
  tripName: string
  expenses: Expense[]
  /** 账本全部账单：日常月度小结用来找上月同名行程 */
  ledgerExpenses?: Expense[]
  /** 正数预算（基准币）；无预算不展示进度条 */
  budget?: number | null
  selectedCategory: string
  onSelectCategory: (category: string) => void
  /** 账单列表排序（消费时间 / 记录时间） */
  sortBy: ExpenseSortBy
  onToggleSort: () => void
}

export default function Summary({
  tripName,
  expenses,
  ledgerExpenses = [],
  budget = null,
  selectedCategory,
  onSelectCategory,
  sortBy,
  onToggleSort,
}: SummaryProps) {
  // 仅作初始值；页内 cycle 不写 localStorage，退出再进仍用设置默认
  const [viewMode, setViewMode] = useState<ViewMode>(() => loadDefaultChartType())
  const currencyMode = useCurrencyDisplayMode()
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()
  const { summaryRef, pressing, sectionProps, previewModal } = useSummaryExport()

  const visible = selectedCategory
    ? expenses.filter((expense) => expense.category === selectedCategory)
    : expenses

  const summaries = useMemo(() => summarize(visible), [visible])
  const primary = summaries[0]
  const totalCount = visible.length
  const amount = primary?.total ?? 0
  const primaryCurrency = primary?.currency ?? 'CNY'
  const amountText = formatAmountWithCurrency(amount, primaryCurrency, currencyMode)
  const categories = primary?.byCategory ?? []
  const isAll = !selectedCategory
  const chartAmountLabel = useMemo(
    () => makeCustomAmountLabel(primaryCurrency, currencyMode),
    [primaryCurrency, currencyMode],
  )

  const budgetMeta = useSummaryBudget({
    isAll,
    budget,
    expenses,
    baseCurrency,
    rates,
  })

  /** 有外币且汇率齐全时，底部显示折算合计 */
  const baseTotalHint = useMemo(() => {
    const hasForeign = visible.some(
      (row) => row.currency.trim().toUpperCase() !== baseCurrency.trim().toUpperCase(),
    )
    if (!hasForeign) return null
    const total = sumToBase(visible, baseCurrency, rates)
    if (total == null) return null
    return formatBaseApprox(total, baseCurrency, currencyMode)
  }, [visible, baseCurrency, rates, currencyMode])

  // 切到具体分类时图表无意义，强制回到文字列表，并隐藏切换钮
  useEffect(() => {
    if (selectedCategory) setViewMode('list')
  }, [selectedCategory])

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
    isAll && shouldShowDailyMonthInsight(tripName)

  if (!selectedCategory && expenses.length === 0) {
    // 日常空账仍给一句小结；旅行空账保持原提示
    if (showDailyTip) {
      return (
        <section className={`${DASHBOARD_CARD} px-5 py-4`}>
          <DailyMonthTip
            tripName={tripName}
            expenses={expenses}
            ledgerExpenses={ledgerExpenses}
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
          isAll={isAll}
          viewMode={viewMode}
          onCycleViewMode={cycleViewMode}
          sortBy={sortBy}
          onToggleSort={onToggleSort}
        />

        {/* key 强制重挂载 + soft-enter：文字/环/折线切换统一轻浮上场 */}
        <div key={viewMode} className="soft-enter">
          {/* 金额：list 大号；pie/line 小号，避免抢图表视线 */}
          {showHero ? (
            <div className="mt-2">
              <p className="text-4xl font-medium tracking-tight tabular-nums text-[#1e293b]">
                {amountText}
              </p>
            </div>
          ) : viewMode === 'pie' || viewMode === 'line' ? (
            <div className="mt-2">
              <p className="text-xl font-medium leading-none tabular-nums tracking-tight text-[#1e293b]">
                {amountText}
              </p>
            </div>
          ) : null}

          {/* 预算条：挂在金额下、图表上，三种视图常驻 */}
          {budgetMeta ? (
            <SummaryBudget
              budgetMeta={budgetMeta}
              showHero={showHero}
              baseCurrency={baseCurrency}
              currencyMode={currencyMode}
            />
          ) : null}

          {showHero ? (
            <SummaryListView
              summaries={summaries}
              categories={categories}
              primaryCurrency={primaryCurrency}
              currencyMode={currencyMode}
              isAll={isAll}
              totalCount={totalCount}
            />
          ) : null}

          <SummaryChart
            viewMode={viewMode}
            categoryChartData={categoryChartData}
            primaryCurrency={primaryCurrency}
            currencyMode={currencyMode}
            isAll={isAll}
            onSelectCategory={onSelectCategory}
            chartAmountLabel={chartAmountLabel}
          />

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
              />
            </div>
          ) : null}
        </div>
      </section>

      {previewModal}
    </>
  )
}
