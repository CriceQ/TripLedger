// size-exempt: 支出构成图与分类下钻交互一体，强相关不宜再拆
/**
 * @file 日常账本 · 当月支出构成（环形图 + 进度条）
 * @description
 * 点击色块/进度条 → 色块外扩 + 深色小气泡二次确认；
 * 点气泡才筛选明细；点图表外空白则缩回。
 */
import { useCallback, useEffect, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import EmptyState from '@/components/ui/EmptyState'
import { renderBreakdownSector } from '@/components/business/summary/DailyExpenseActiveShape'
import DailyExpenseLegend from '@/components/business/summary/DailyExpenseLegend'
import DailyExpenseProgressList from '@/components/business/summary/DailyExpenseProgressList'
import { DailyExpenseTooltipContent } from '@/components/business/summary/DailyExpenseTooltip'
import {
  COMPACT_TIP_POS,
  DEFAULT_TIP_POS,
  resolveCategoryName,
  takeTopBreakdownRows,
  tipAnchorFromSector,
  type BreakdownRow,
  type TipPos,
} from '@/components/business/summary/dailyExpenseBreakdownModel'
import type { MoneyMode } from '@/components/business/summary/dailyHeatmapModel'
import { getCategoryColor } from '@/config/theme'
import {
  formatAmountWithCurrency,
  type CurrencyDisplayMode,
} from '@/utils/currencyDisplay'

export type { BreakdownRow }

type Props = {
  rows: BreakdownRow[]
  total: number
  currency: string
  currencyMode: CurrencyDisplayMode
  onSelectCategory: (category: string) => void
  /** 汇总单槽压缩：更小环 + 更少进度条 */
  compact?: boolean
  /** 支出构成 / 收入来源 */
  moneyMode?: MoneyMode
}

/** @description 环形图 + 图例 + Top 进度条 + 轻量气泡 */
export default function DailyExpenseBreakdown({
  rows,
  total,
  currency,
  currencyMode,
  onSelectCategory,
  compact = false,
  moneyMode = 'expense',
}: Props) {
  const centerLabel = moneyMode === 'income' ? '总收入' : '总支出'
  const emptyLabel =
    moneyMode === 'income' ? '暂无收入构成' : '暂无支出构成'
  const topLimit = compact ? 4 : undefined
  const chartData = takeTopBreakdownRows(rows, topLimit).map((row) => ({
    name: row.category,
    category: row.category,
    value: row.total,
    amount: row.total,
    fill: getCategoryColor(row.category),
  }))
  const totalText = formatAmountWithCurrency(total, currency, currencyMode)

  const [activeIndex, setActiveIndex] = useState<number | undefined>()
  const [tipPos, setTipPos] = useState<TipPos | undefined>()

  const activeRow =
    activeIndex != null && activeIndex >= 0 && activeIndex < chartData.length
      ? chartData[activeIndex]
      : null

  const clearPeek = useCallback(() => {
    setActiveIndex(undefined)
    setTipPos(undefined)
  }, [])

  const fallbackTip = compact ? COMPACT_TIP_POS : DEFAULT_TIP_POS

  /** 选中色块：外扩 + 显示气泡（不直接筛列表） */
  const openPeek = useCallback(
    (index: number, anchor?: TipPos) => {
      if (index < 0 || index >= chartData.length) return
      setActiveIndex(index)
      setTipPos(anchor ?? fallbackTip)
    },
    [chartData.length, fallbackTip],
  )

  const confirmPeek = useCallback(
    (category: string) => {
      clearPeek()
      onSelectCategory(category)
    },
    [clearPeek, onSelectCategory],
  )

  // 点图表外空白：气泡消失、色块缩回
  useEffect(() => {
    if (activeIndex === undefined) return
    function onPointerDown(event: PointerEvent) {
      const node = event.target as HTMLElement | null
      if (
        node?.closest?.(
          '[data-breakdown-chart], [data-breakdown-tip], [data-breakdown-pick]',
        )
      ) {
        return
      }
      clearPeek()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [activeIndex, clearPeek])

  if (total <= 0 || chartData.length === 0) {
    return (
      <EmptyState
        compact
        illustration="wallet"
        title={emptyLabel}
        hint="记几笔之后，构成会慢慢显现"
        className="mt-2"
      />
    )
  }

  const chartSize = compact ? 'h-[132px] w-[132px]' : 'h-[180px] w-[180px]'

  return (
    <div
      className={compact ? 'space-y-2.5' : 'mt-4 space-y-4'}
      data-summary-interactive
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
    >
      <div
        data-breakdown-chart
        className={`relative mx-auto overflow-visible select-none [-webkit-tap-highlight-color:transparent] [&_.recharts-sector]:outline-none [&_path]:outline-none [&_svg]:outline-none ${chartSize}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="62%"
              outerRadius="80%"
              paddingAngle={2}
              stroke="none"
              cornerRadius={4}
              isAnimationActive={false}
              style={{ outline: 'none', cursor: 'pointer' }}
              shape={(props) =>
                renderBreakdownSector(
                  props,
                  activeIndex !== undefined && props.index === activeIndex,
                )
              }
              activeShape={(props) => renderBreakdownSector(props, true)}
              onClick={(data, index) => {
                const name = resolveCategoryName(data)
                const resolved =
                  name != null
                    ? chartData.findIndex((row) => row.category === name)
                    : index
                const idx = resolved >= 0 ? resolved : index
                openPeek(idx, tipAnchorFromSector(data as never))
              }}
            >
              {chartData.map((entry) => (
                <Cell
                  key={entry.category}
                  fill={entry.fill}
                  stroke="none"
                  style={{ outline: 'none', cursor: 'pointer' }}
                />
              ))}
            </Pie>
            <Tooltip
              trigger="click"
              cursor={false}
              shared={false}
              isAnimationActive={false}
              active={activeIndex !== undefined}
              defaultIndex={activeIndex}
              /* 固定 x/y：圆环正上/正下，避开圆心总支出 */
              position={
                tipPos
                  ? { x: tipPos.x, y: tipPos.y }
                  : { x: fallbackTip.x, y: fallbackTip.y }
              }
              allowEscapeViewBox={{ x: true, y: true }}
              wrapperStyle={{
                zIndex: 30,
                outline: 'none',
                pointerEvents: 'auto',
                overflow: 'visible',
              }}
              content={(props) => (
                <DailyExpenseTooltipContent
                  active={props.active}
                  payload={props.payload as never}
                  currency={currency}
                  currencyMode={currencyMode}
                  fallbackCategory={activeRow?.category}
                  fallbackValue={activeRow?.value}
                  tipSide={tipPos?.side ?? 'above'}
                  onConfirm={confirmPeek}
                />
              )}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-[10px] font-light tracking-wide text-mute-warm-soft">
            {centerLabel}
          </p>
          <p
            className={`mt-0.5 truncate text-center font-medium tabular-nums tracking-tight text-ink-deep ${
              compact
                ? 'max-w-[6.5rem] text-sm'
                : 'max-w-[7.5rem] text-base'
            }`}
          >
            {totalText}
          </p>
        </div>
      </div>

      <DailyExpenseLegend
        rows={chartData}
        total={total}
        activeIndex={activeIndex}
        onPeek={openPeek}
      />

      <div data-breakdown-pick>
        <DailyExpenseProgressList
          rows={chartData}
          total={total}
          formatAmount={(value) =>
            formatAmountWithCurrency(value, currency, currencyMode)
          }
          activeIndex={activeIndex}
          onPeek={openPeek}
          compact={compact}
        />
      </div>
    </div>
  )
}
