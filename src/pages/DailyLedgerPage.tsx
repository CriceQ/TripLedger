/**
 * @file 日常账本 · 明细 Tab 主视图
 * @description
 * 骨架：Header 固定 + 吸顶控制面板（流水|统计 / 筛选 / 月份）+ 列表独立滚动。
 * 流水走服务端分页；统计按区间拉取；禁止依赖整本账本全量数组渲染流水。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import PullToRefresh from 'react-simple-pull-to-refresh'
import DailyFlowPanel from '@/components/business/daily/DailyFlowPanel'
import DailyFlowToolbar from '@/components/business/daily/DailyFlowToolbar'
import DailyLedgerHeader from '@/components/business/daily/DailyLedgerHeader'
import DailyLedgerMoreSheets from '@/components/business/daily/DailyLedgerMoreSheets'
import DailyMonthWheelSheet from '@/components/business/daily/DailyMonthWheelSheet'
import DailyStatsPanel from '@/components/business/daily/DailyStatsPanel'
import {
  PullRefreshHint,
  PullRefreshRefreshing,
} from '@/components/layout/PullRefreshIndicator'
import { showToast } from '@/components/ui/Toast'
import { fetchExpensesInRange } from '@/api/expenses'
import type { Expense, TransactionType } from '@/types'
import { useDailyStatsExpenses } from '@/hooks/useDailyStatsExpenses'
import type { DailyFlowTxFilter } from '@/hooks/useDailyFlowExpenses'
import {
  rangeForYearMonth,
  rangeThisYear,
  type DateRange,
} from '@/utils/dailyLedger'
import {
  currentMonthKey,
  parseMonthKey,
  toMonthKey,
  type MonthKey,
} from '@/utils/dailyFlow'

type HomeTab = 'flow' | 'stats'

type Props = {
  spaceId: string | null
  spaceLabel: string
  /**
   * 编辑/记一笔时父级隐藏本页但不卸载。
   * 从 true→false 时对流水做静默刷新，避免返回闪烁。
   */
  dormant?: boolean
  /** 合并分页/区间结果进全局 store，供编辑删除按 id 查找 */
  onMergeExpenses: (rows: Expense[]) => void
  /** 导出当前子 Tab 相关账单 */
  onExport: (rows: Expense[]) => void
  /** 导入账单文件 */
  onImportFile: (file: File) => void
  onAdd: (category?: string, transactionType?: TransactionType) => void
  onEdit: (id: string) => void
  onCopy?: (id: string) => void
  onDelete: (id: string) => void
  onDeleteMany: (ids: string[]) => Promise<void>
  onRefresh: () => Promise<void>
}

const HOME_TABS: { id: HomeTab; label: string }[] = [
  { id: 'flow', label: '流水' },
  { id: 'stats', label: '统计' },
]

/** @description 日常明细 Tab：吸顶控制面板 + 分页流水 */
export function DailyLedgerPage({
  spaceId,
  spaceLabel,
  dormant = false,
  onMergeExpenses,
  onExport,
  onImportFile,
  onAdd,
  onEdit,
  onCopy,
  onDelete,
  onRefresh,
}: Props) {
  const [homeTab, setHomeTab] = useState<HomeTab>('flow')
  const [statsRange, setStatsRange] = useState<DateRange>(() => rangeThisYear())
  /** 瀑布锚点月：换月重置列表 */
  const [anchorMonthKey, setAnchorMonthKey] = useState<MonthKey>(() =>
    currentMonthKey(),
  )
  /** 顶栏展示月：滚动联动 */
  const [visibleMonthKey, setVisibleMonthKey] = useState<MonthKey>(() =>
    currentMonthKey(),
  )
  const [txFilter, setTxFilter] = useState<DailyFlowTxFilter>('')
  const [category, setCategory] = useState('')
  const [monthOpen, setMonthOpen] = useState(false)
  const [flowTotal, setFlowTotal] = useState(0)
  const [moreOpen, setMoreOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const flowRefreshRef = useRef<(() => Promise<void>) | null>(null)
  const wasDormantRef = useRef(dormant)

  const title = spaceLabel.trim() || '日常账本'

  const pickerRange = useMemo(() => {
    const parsed = parseMonthKey(visibleMonthKey)
    if (!parsed) {
      return rangeForYearMonth(
        new Date().getFullYear(),
        new Date().getMonth() + 1,
      )
    }
    return rangeForYearMonth(parsed.year, parsed.month)
  }, [visibleMonthKey])

  // 从编辑页返回：静默刷新流水，不清空列表
  useEffect(() => {
    if (wasDormantRef.current && !dormant) {
      void flowRefreshRef.current?.()
    }
    wasDormantRef.current = dormant
  }, [dormant])

  const stats = useDailyStatsExpenses({
    spaceId: homeTab === 'stats' ? spaceId : null,
    dateRange: statsRange,
    onMergeExpenses,
  })

  const headerSubtitle =
    homeTab === 'flow'
      ? flowTotal > 0
        ? `已加载 ${flowTotal} 笔`
        : '暂无流水 · 点右上角记支出或收入'
      : stats.isLoading
        ? '统计加载中…'
        : stats.summary
          ? '区间汇总已就绪'
          : '该区间暂无账单'

  async function handleExport() {
    const id = String(spaceId ?? '').trim()
    if (!id) {
      showToast('请先选择账本')
      return
    }
    try {
      if (homeTab === 'stats') {
        const rows =
          stats.items.length > 0
            ? stats.items
            : await fetchExpensesInRange(id, {
                dateStart: statsRange.start,
                dateEnd: statsRange.end,
                requestKey: null,
              })
        onExport(rows)
        return
      }
      const parsed = parseMonthKey(anchorMonthKey)
      const range = parsed
        ? rangeForYearMonth(parsed.year, parsed.month)
        : rangeForYearMonth(new Date().getFullYear(), new Date().getMonth() + 1)
      const rows = await fetchExpensesInRange(id, {
        dateStart: range.start,
        dateEnd: range.end,
        requestKey: null,
      })
      onExport(rows)
    } catch (error) {
      const message = error instanceof Error ? error.message : '导出失败'
      showToast(message)
    }
  }

  const handlePullRefresh = useCallback(async () => {
    await Promise.all([
      onRefresh(),
      flowRefreshRef.current?.() ?? Promise.resolve(),
    ])
  }, [onRefresh])

  function applyAnchorMonth(range: DateRange) {
    const match = /^(\d{4})-(\d{2})/.exec(range.start)
    const key = match
      ? toMonthKey(Number(match[1]), Number(match[2]))
      : currentMonthKey()
    setAnchorMonthKey(key)
    setVisibleMonthKey(key)
  }

  function handleTxFilterChange(next: DailyFlowTxFilter) {
    setTxFilter(next)
    setCategory('')
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <DailyLedgerHeader
        title={title}
        subtitle={headerSubtitle}
        onOpenMore={() => setMoreOpen(true)}
        onAdd={onAdd}
      />

      {/* 吸顶控制面板：流水|统计 + 筛选 + 月份 */}
      <div className="z-30 w-full shrink-0 border-b border-stone-200/60 bg-[#fafaf8]">
        <div
          role="tablist"
          aria-label="日常视图"
          className="mx-6 mt-1 flex rounded-lg bg-gray-100 p-1"
        >
          {HOME_TABS.map((tab) => {
            const selected = homeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`min-h-9 flex-1 rounded-md text-[13px] font-light tracking-tight transition-colors duration-200 ${
                  selected
                    ? 'bg-white font-medium text-slate-600 shadow-sm'
                    : 'text-gray-400'
                }`}
                onClick={() => setHomeTab(tab.id)}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        {homeTab === 'flow' ? (
          <DailyFlowToolbar
            monthKey={visibleMonthKey}
            txFilter={txFilter}
            category={category}
            onOpenMonth={() => setMonthOpen(true)}
            onTxFilterChange={handleTxFilterChange}
            onCategoryChange={setCategory}
          />
        ) : (
          <div className="h-2" aria-hidden />
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <PullToRefresh
          onRefresh={handlePullRefresh}
          pullingContent={<PullRefreshHint />}
          refreshingContent={<PullRefreshRefreshing />}
          pullDownThreshold={68}
          maxPullDownDistance={96}
          resistance={1.4}
          backgroundColor="transparent"
          className="ledger-ptr min-h-0 flex-1"
        >
          <div
            className={
              homeTab === 'flow'
                ? 'flex min-h-0 flex-1 flex-col pt-1'
                : 'hidden'
            }
          >
            <DailyFlowPanel
              spaceId={spaceId}
              monthKey={anchorMonthKey}
              txFilter={txFilter}
              category={category}
              onEdit={onEdit}
              onCopy={onCopy}
              onDelete={onDelete}
              onVisibleMonthChange={setVisibleMonthKey}
              onMergeExpenses={onMergeExpenses}
              onTotalChange={setFlowTotal}
              refreshRef={flowRefreshRef}
            />
          </div>
          {homeTab === 'stats' ? (
            <div className="flex min-h-0 flex-1 flex-col pt-1">
              <DailyStatsPanel
                expenses={stats.items}
                summary={stats.summary}
                dateRange={statsRange}
                onDateRangeChange={setStatsRange}
                onEdit={onEdit}
                loading={stats.isLoading}
              />
            </div>
          ) : null}
        </PullToRefresh>
      </div>

      <DailyMonthWheelSheet
        open={monthOpen}
        value={pickerRange}
        onClose={() => setMonthOpen(false)}
        onChange={applyAnchorMonth}
      />

      <DailyLedgerMoreSheets
        moreOpen={moreOpen}
        importOpen={importOpen}
        onCloseMore={() => setMoreOpen(false)}
        onOpenImport={() => setImportOpen(true)}
        onCloseImport={() => setImportOpen(false)}
        onExport={() => {
          void handleExport()
        }}
        onImportFile={onImportFile}
      />
    </div>
  )
}
