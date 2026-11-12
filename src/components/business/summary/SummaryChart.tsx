// size-exempt: 汇总图类型切换与 Recharts 渲染一体，强相关不宜再拆
/**
 * @file 汇总卡环形图 / 折线图（Recharts）
 */
import type { ReactNode } from 'react'
import {
  Area,
  AreaChart,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import EmptyState from '@/components/ui/EmptyState'
import { getCategoryColor } from '@/config/theme'
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'
import type { CurrencyDisplayMode } from '@/utils/currencyDisplay'
import {
  AREA_GRADIENT_ID,
  LINE_STROKE,
  deepenMacaron,
  type CategoryChartRow,
  type ViewMode,
} from '@/components/business/summary/summaryModel'

/**
 * @description 折线节点：按分类填马卡龙色，白描边
 */
function CustomDot(props: {
  cx?: number
  cy?: number
  payload?: { category?: string }
}) {
  const { cx, cy, payload } = props
  if (cx == null || cy == null) return null
  const fill = getCategoryColor(String(payload?.category ?? ''))
  return (
    <circle cx={cx} cy={cy} r={4} fill={fill} stroke="#fff" strokeWidth={2} />
  )
}

/**
 * @description 折线金额标签工厂；金额走全局 formatAmountWithCurrency
 */
export function makeCustomAmountLabel(
  currencyCode: string,
  mode: CurrencyDisplayMode,
) {
  return function CustomAmountLabel(props: {
    x?: string | number
    y?: string | number
    value?: unknown
    payload?: { category?: string }
  }) {
    const { x, y, value, payload } = props
    if (x == null || y == null) return null
    const n = Number(value)
    if (!Number.isFinite(n)) return null
    const text = formatAmountWithCurrency(n, currencyCode, mode)
    const fill = deepenMacaron(getCategoryColor(String(payload?.category ?? '')))
    return (
      <text
        x={Number(x)}
        y={Number(y) - 8}
        fill={fill}
        fontSize={10}
        textAnchor="middle"
      >
        {text}
      </text>
    )
  }
}

type SummaryChartProps = {
  viewMode: ViewMode
  categoryChartData: CategoryChartRow[]
  primaryCurrency: string
  currencyMode: CurrencyDisplayMode
  isAll: boolean
  onSelectCategory: (category: string) => void
  chartAmountLabel: (props: {
    x?: string | number
    y?: string | number
    value?: unknown
    payload?: { category?: string }
  }) => ReactNode
}

/**
 * @description pie / line 视图；list 时返回 null。类名与拆分前一致。
 */
export default function SummaryChart({
  viewMode,
  categoryChartData,
  primaryCurrency,
  currencyMode,
  isAll,
  onSelectCategory,
  chartAmountLabel,
}: SummaryChartProps) {
  if (viewMode === 'pie') {
    return (
      <div className="mt-3 flex w-full flex-col items-center justify-center">
        {categoryChartData.length === 0 ? (
          <EmptyState
            compact
            illustration="leaf"
            title="还没有分类数据"
            className="h-[140px] py-4"
          />
        ) : (
          <div className="flex w-full flex-col items-center gap-5">
            {/* 苹果风圆环：间隙 + 圆角端头 */}
            <div className="pointer-events-none relative h-[160px] w-full max-w-[180px] select-none [-webkit-tap-highlight-color:transparent] [&_svg]:outline-none">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                  <Pie
                    data={categoryChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={70}
                    paddingAngle={6}
                    cornerRadius={8}
                    stroke="none"
                    activeShape={false}
                    isAnimationActive={false}
                  >
                    {categoryChartData.map((entry) => (
                      <Cell
                        key={entry.category}
                        fill={entry.fill}
                        stroke="none"
                        style={{ outline: 'none' }}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 px-1">
              {categoryChartData.map((row) => (
                <button
                  key={row.category}
                  type="button"
                  className="inline-flex items-center gap-1.5 text-xs text-ink transition-opacity active:opacity-70"
                  onClick={() => {
                    if (isAll) onSelectCategory(row.category)
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: row.fill }}
                  />
                  <span className="font-light">{row.category}</span>
                  <span className="font-medium tabular-nums">
                    {formatAmountWithCurrency(
                      row.value,
                      primaryCurrency,
                      currencyMode,
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  if (viewMode === 'line') {
    return (
      <div className="pointer-events-none mt-2 h-[180px] w-full select-none [-webkit-tap-highlight-color:transparent] [&_svg]:outline-none">
        {categoryChartData.length === 0 ? (
          <EmptyState
            compact
            illustration="leaf"
            title="还没有分类数据"
            className="h-full py-4"
          />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={categoryChartData}
              margin={{ top: 20, right: 12, left: 12, bottom: 0 }}
            >
              <defs>
                <linearGradient id={AREA_GRADIENT_ID} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={LINE_STROKE} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={LINE_STROKE} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="category"
                tick={{ fill: '#9ca3af', fontSize: 11 }} /* theme.muteSoft */
                axisLine={false}
                tickLine={false}
                interval={0}
                dy={2}
              />
              <YAxis hide />
              <Area
                type="monotone"
                dataKey="amount"
                name="分类支出"
                stroke={LINE_STROKE}
                strokeWidth={2.5}
                fill={`url(#${AREA_GRADIENT_ID})`}
                dot={<CustomDot />}
                activeDot={false}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="amount"
                  content={chartAmountLabel as never}
                />
              </Area>
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    )
  }

  return null
}
