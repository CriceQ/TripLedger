/**
 * @file 日常账本 · 明细 Tab 主视图
 * @description
 * 骨架：Header 固定 + 吸顶控制面板（流水|统计 / 筛选 / 月份）+ 列表独立滚动。
 * 流水走服务端分页；统计按区间拉取；禁止依赖整本账本全量数组渲染流水。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import PullToRefresh from 'react-simple-pull-to-refresh'
import DailyExportRangeSheet from '@/components/business/daily/DailyExportRangeSheet'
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
  allowsExportSpan,
  formatDateRangeLabel,
  rangeForYearMonth,
  rangeThisMonth,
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
  /** 按选定区间拉数后导出（与页面列表状态解耦） */
  onExport: (rows: Expense[]) => void | Promise<void>
  /** 导入账单文件（可返回 Promise，结束后刷新流水） */
  onImportFile: (file: File) => void | Promise<void>
  onAdd: (category?: string, transactionType?: TransactionType) => void
  onEdit: (id: string) => void
  onCopy?: (id: string) => void
  onDelete: (id: string) => void | Promise<void>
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
  const flowPanelRef = useRef<HTMLDivElement | null>(null)
  // 默认当月：跨度 ≤31 天，构成|日历|每日|月度四档都可见（整年会藏日历/每日）
  const [statsRange, setStatsRange] = useState<DateRange>(() => rangeThisMonth())

  // 切回「流水」时重播淡入上浮，内容区不生硬闪现
  useEffect(() => {
    if (homeTab !== 'flow') return
    const el = flowPanelRef.current
    if (!el) return
    el.classList.remove('soft-enter')
    void el.offsetWidth
    el.classList.add('soft-enter')
  }, [homeTab])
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
  const [exportOpen, setExportOpen] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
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

  /**
   * @description
   * 按导出面板选定的区间独立拉数（不复用页面列表状态），再交给父级写表。
   * 超 2 年在面板层已拦；此处再兜底一次。
   */
  async function handleExportWithRange(exportRange: DateRange) {
    const id = String(spaceId ?? '').trim()
    if (!id) {
      showToast('请先选择账本')
      return
    }
    if (!allowsExportSpan(exportRange)) {
      showToast('最多只能导出两年内的数据')
      return
    }

    setExportBusy(true)
    try {
      showToast(`正在导出 ${formatDateRangeLabel(exportRange)}…`)
      const rows = await fetchExpensesInRange(id, {
        dateStart: exportRange.start,
        dateEnd: exportRange.end,
        requestKey: null,
      })
      if (rows.length === 0) {
        showToast('该区间没有可导出的账单')
        return
      }
      await onExport(rows)
      setExportOpen(false)
    } catch (error) {
      const message = error instanceof Error ? error.message : '导出失败'
      showToast(message)
    } finally {
      setExportBusy(false)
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

      {/* 吸顶控制中心：三排紧凑 gap-2，触感跟手 */}
      <div className="z-30 w-full shrink-0 border-b border-stone-200/60 bg-paper">
        <div className="flex flex-col gap-2 px-6 pb-2 pt-1">
          {/* 一级：流水 | 统计 · 等宽大按钮 */}
          <div
            role="tablist"
            aria-label="日常视图"
            className="flex w-full rounded-lg bg-gray-100 p-1"
          >
            {HOME_TABS.map((tab) => {
              const selected = homeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`min-h-9 flex-1 rounded-md text-[13px] font-light tracking-tight transition-all duration-150 ease-out active:scale-[0.98] ${
                    selected
                      ? 'bg-white font-medium text-slate-600 shadow-paper-sm'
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
          ) : null}
        </div>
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
          {/* 流水保活：切回时重播 soft-enter，避免生硬闪现 */}
          <div
            ref={flowPanelRef}
            className={
              homeTab === 'flow'
                ? 'soft-enter flex min-h-0 flex-1 flex-col pt-1'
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
            <div
              key="stats-panel"
              className="soft-enter flex min-h-0 flex-1 flex-col pt-1"
            >
              <DailyStatsPanel
                spaceId={spaceId}
                expenses={stats.items}
                summary={stats.summary}
                dateRange={statsRange}
                onEdit={onEdit}
                loading={stats.isLoading}
                onDateRangeChange={setStatsRange}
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
          setMoreOpen(false)
          setExportOpen(true)
        }}
        onImportFile={(file) => {
          void (async () => {
            await onImportFile(file)
            // 导入写入的是服务端；刷新分页流水，避免只见遮罩不见列表
            await flowRefreshRef.current?.()
          })()
        }}
      />

      <DailyExportRangeSheet
        open={exportOpen}
        busy={exportBusy}
        onClose={() => {
          if (exportBusy) return
          setExportOpen(false)
        }}
        onConfirm={(range) => {
          void handleExportWithRange(range)
        }}
      />
    </div>
  )
}
