/**
 * @file 跨账本月度支出趋势折线（无交互点，马卡龙同色）
 */
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  CrossSpaceSeries,
  CrossSpaceTrendRow,
} from '@/utils/crossSpaceStats'

type Props = {
  trend: CrossSpaceTrendRow[]
  series: CrossSpaceSeries[]
}

/** Y 轴极简刻度：≥1万用「万」，否则整数 */
function formatAxisAmount(value: number): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return ''
  const abs = Math.abs(n)
  if (abs >= 10_000) {
    const wan = abs / 10_000
    const text = Number.isInteger(wan) ? String(wan) : wan.toFixed(1).replace(/\.0$/, '')
    return `${n < 0 ? '-' : ''}${text}万`
  }
  return String(Math.round(n))
}

/** 多账本 × 近半年按月平滑折线；账本 >3 时降透明度减轻交织 */
export default function CrossSpaceTrendSection({ trend, series }: Props) {
  const strokeOpacity = series.length > 3 ? 0.7 : 0.95

  return (
    <section className="px-1 pt-4">
      <p className="mb-2 text-center text-[11px] font-light text-mute-soft">
        各账本月度支出趋势
      </p>
      <div className="pointer-events-none h-[220px] w-full select-none [-webkit-tap-highlight-color:transparent] [&_svg]:outline-none">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={trend}
            margin={{ top: 8, right: 10, left: 10, bottom: 10 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="#f1f5f9"
              strokeWidth={1}
            />
            <XAxis
              dataKey="label"
              tick={{ fill: '#c4c0ba', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              dy={4}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={36}
              tick={{ fill: '#94a3b8', fontSize: 10 }}
              tickFormatter={formatAxisAmount}
            />
            {series.map((item) => (
              <Line
                key={item.spaceId}
                type="monotone"
                dataKey={item.spaceId}
                name={item.name}
                stroke={item.color}
                strokeWidth={2}
                strokeOpacity={strokeOpacity}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 flex flex-wrap justify-center gap-4 px-1">
        {series.map((item) => (
          <li
            key={item.spaceId}
            className="inline-flex items-center gap-1.5 text-xs font-light text-mute-warm"
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            <span className="max-w-[8rem] truncate">{item.name}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
