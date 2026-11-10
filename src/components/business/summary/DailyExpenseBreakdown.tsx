/**
 * @file 日常账本 · 当月支出构成（环形图 + 进度条）
 * @description
 * 点击色块/进度条 → 色块外扩 + 深色小气泡二次确认；
 * 点气泡才筛选明细；点图表外空白则缩回。
 */
import { useCallback, useEffect, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { renderBreakdownSector } from '@/components/business/summary/DailyExpenseActiveShape'
import DailyExpenseLegend from '@/components/business/summary/DailyExpenseLegend'
import DailyExpenseProgressList from '@/components/business/summary/DailyExpenseProgressList'
import { DailyExpenseTooltipContent } from '@/components/business/summary/DailyExpenseTooltip'
import {
  DEFAULT_TIP_POS,
  resolveCategoryName,
  takeTopBreakdownRows,
  tipAnchorFromSector,
  type BreakdownRow,
  type TipPos,
} from '@/components/business/summary/dailyExpenseBreakdownModel'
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
}

/** @description 环形图 + 图例 + Top 进度条 + 轻量气泡 */
export default function DailyExpenseBreakdown({
  rows,
  total,
  currency,
  currencyMode,
  onSelectCategory,
}: Props) {
  const chartData = takeTopBreakdownRows(rows).map((row) => ({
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

  /** 选中色块：外扩 + 显示气泡（不直接筛列表） */
  const openPeek = useCallback(
    (index: number, anchor?: TipPos) => {
      if (index < 0 || index >= chartData.length) return
      setActiveIndex(index)
      setTipPos(anchor ?? DEFAULT_TIP_POS)
    },
    [chartData.length],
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
      <p className="mt-4 text-center text-sm font-light text-[#c4c0ba]">
        暂无支出构成
      </p>
    )
  }

  return (
    <div
      className="mt-4 space-y-4"
      data-summary-interactive
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
    >
      <div
        data-breakdown-chart
        className="relative mx-auto h-[180px] w-[180px] overflow-visible select-none [-webkit-tap-highlight-color:transparent] [&_.recharts-sector]:outline-none [&_path]:outline-none [&_svg]:outline-none"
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
                  : { x: DEFAULT_TIP_POS.x, y: DEFAULT_TIP_POS.y }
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
          <p className="text-[10px] font-light tracking-wide text-[#c4c0ba]">
            总支出
          </p>
          <p className="mt-0.5 max-w-[7.5rem] truncate text-center text-base font-medium tabular-nums tracking-tight text-[#1e293b]">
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
        />
      </div>
    </div>
  )
}
