/**
 * @file 日常账本 · 每日柱图绘制层
 * @description 左 Y 轴 + 可横滑柱区 + 透明日格点击层（彻底避开 Recharts 激活框）。
 */
import type { RefObject } from 'react'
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
import {
  formatDayAxisTick,
  formatDayCompareLabel,
  type DayCompareRow,
} from '@/components/business/summary/dailyDayCompareModel'
import {
  formatAmountWithCurrency,
  type CurrencyDisplayMode,
} from '@/utils/currencyDisplay'

/** 选中：柔和主体深绿 */
const FILL_ACTIVE = '#059669'
/** 有金额未选中：极浅薄荷绿 */
const FILL_DAY = '#bbf7d0'
/** 零金额矮柱 */
const FILL_EMPTY = '#f1f5f9'

const CHART_MARGIN = { top: 22, right: 8, left: 0, bottom: 0 }
/** 「按日」组合：无柱顶标签，压矮给热力让位 */
const CHART_MARGIN_COMPACT = { top: 8, right: 6, left: 0, bottom: 0 }

type Props = {
  rows: DayCompareRow[]
  yMax: number
  currency: string
  currencyMode: CurrencyDisplayMode
  activeKey: string
  moneyLabel: string
  scrollRef: RefObject<HTMLDivElement | null>
  onSelectIndex: (index: number) => void
  /** 压到约 120px，去掉柱顶金额 */
  compact?: boolean
  /** 少量柱居中，不拉满整行 */
  clustered?: boolean
}

/** @description 柱顶只标 Top 金额，其余留白 */
function formatTopLabel(
  props: Record<string, unknown>,
  currency: string,
  currencyMode: CurrencyDisplayMode,
) {
  const payload = props.payload as DayCompareRow | undefined
  if (!payload?.showLabel || payload.amount <= 0) return null
  const x = Number(props.x ?? 0)
  const y = Number(props.y ?? 0)
  const text = formatAmountWithCurrency(
    payload.amount,
    payload.currency || currency,
    currencyMode,
  )
  return (
    <text
      x={x}
      y={y - 6}
      textAnchor="middle"
      className="fill-mute text-[9px] font-light tabular-nums"
    >
      {text}
    </text>
  )
}

/** @description 极简马卡龙每日柱；点击走透明覆盖层 */
export default function DailyDayBars({
  rows,
  yMax,
  currency,
  currencyMode,
  activeKey,
  moneyLabel,
  scrollRef,
  onSelectIndex,
  compact = false,
  clustered = false,
}: Props) {
  const margin = clustered
    ? { top: 20, right: 0, left: -20, bottom: 0 }
    : compact ? CHART_MARGIN_COMPACT : CHART_MARGIN
  const chartH = clustered ? 'h-[160px] max-h-[168px]' : compact ? 'h-[120px] max-h-[120px]' : 'h-[168px]'
  /** 整月按日柱仍横滑；短区间铺满 */
  const fit = !clustered && rows.length > 0 && rows.length <= 6
  const yWidth = compact ? 28 : 34
  const tickSize = clustered ? 10 : compact ? 8 : 10

  return (
    <div
      className={`daily-month-chart flex w-full select-none outline-none [-webkit-tap-highlight-color:transparent] ${chartH}`}
    >
      <div className={`h-full shrink-0 ${clustered ? 'w-9' : compact ? 'w-8' : 'w-9'}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ ...margin, right: 0 }}>
            <YAxis
              dataKey="barValue"
              domain={[0, yMax]}
              width={yWidth}
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#cbd5e1', fontSize: tickSize }}
              tickFormatter={formatDayAxisTick}
            />
            <XAxis dataKey="label" hide />
            <Bar
              dataKey="barValue"
              fill="transparent"
              isAnimationActive={false}
              activeBar={false}
              style={{ pointerEvents: 'none' }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div
        ref={scrollRef}
        className="relative min-w-0 flex-1 overflow-x-auto [-webkit-overflow-scrolling:touch]"
      >
        <div className={`relative h-full ${clustered || fit ? 'w-full' : 'min-w-[500px]'}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={rows}
              margin={margin}
              barCategoryGap={clustered ? 12 : '18%'}
              barGap={clustered ? 8 : 4}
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
                tick={{
                  fill: '#cbd5e1',
                  fontSize: clustered ? 10 : compact ? (fit ? 10 : 8) : 9,
                }}
              />
              <YAxis hide domain={[0, yMax]} />
              <Bar
                dataKey="barValue"
                radius={[4, 4, 0, 0]}
                minPointSize={clustered ? 4 : undefined}
                maxBarSize={clustered ? 40 : compact ? (fit ? 28 : 12) : 14}
                isAnimationActive={false}
                activeBar={false}
                style={{ pointerEvents: 'none' }}
              >
                {rows.map((row) => {
                  const picked = Boolean(activeKey) && row.key === activeKey
                  const fill = picked
                    ? FILL_ACTIVE
                    : row.amount <= 0
                      ? FILL_EMPTY
                      : FILL_DAY
                  return (
                    <Cell
                      key={row.key}
                      fill={fill}
                      fillOpacity={row.amount <= 0 ? 1 : picked ? 1 : 0.85}
                      stroke={row.amount <= 0 ? '#e2e8f0' : 'none'}
                      strokeWidth={row.amount <= 0 ? 1 : 0}
                      style={{ outline: 'none', pointerEvents: 'none' }}
                    />
                  )
                })}
                {!compact ? (
                  <LabelList
                    dataKey="amount"
                    content={(props) =>
                      formatTopLabel(
                        props as Record<string, unknown>,
                        currency,
                        currencyMode,
                      )
                    }
                  />
                ) : null}
              </Bar>
            </BarChart>
          </ResponsiveContainer>

          {/* 透明日格：接点击，不触发 Recharts 激活矩形 */}
          <div
            className="absolute inset-0 z-10 flex"
            style={{ paddingTop: margin.top }}
          >
            {rows.map((row, index) => (
              <button
                key={row.key}
                type="button"
                aria-label={`${row.label || formatDayCompareLabel(row.key)} ${moneyLabel}`}
                aria-pressed={Boolean(activeKey) && row.key === activeKey}
                className="h-full min-w-0 flex-1 bg-transparent outline-none [-webkit-tap-highlight-color:transparent]"
                onClick={() => onSelectIndex(index)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
