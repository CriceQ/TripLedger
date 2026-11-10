/**
 * @file 日常支出构成 · 圆点图例
 * @description 点击与色块一致：打开轻量气泡确认，不直接筛列表。
 */
type LegendRow = {
  category: string
  value: number
  fill: string
}

type Props = {
  rows: LegendRow[]
  total: number
  activeIndex: number | undefined
  onPeek: (index: number) => void
}

/** @description 纯文字圆点图例 */
export default function DailyExpenseLegend({
  rows,
  total,
  activeIndex,
  onPeek,
}: Props) {
  return (
    <div className="flex flex-wrap justify-center gap-x-3.5 gap-y-1.5 px-1">
      {rows.map((row, index) => {
        const pct = total > 0 ? Math.round((row.value / total) * 1000) / 10 : 0
        const selected = activeIndex === index
        return (
          <button
            key={row.category}
            type="button"
            data-breakdown-pick
            className="inline-flex items-center gap-1.5 transition-opacity duration-100 active:opacity-70"
            style={{ opacity: selected ? 1 : 0.85 }}
            onClick={() => onPeek(index)}
          >
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: row.fill }}
            />
            <span className="text-[11px] font-light text-[#787774]">
              {row.category}
            </span>
            <span className="text-[11px] font-medium tabular-nums text-[#94a3b8]">
              {pct}%
            </span>
          </button>
        )
      })}
    </div>
  )
}
