/**
 * @file 日常支出构成 · Top 分类进度条
 * @description 点击行打开确认弹窗（由父组件 openPeek 处理），并同步高亮。
 */
type ProgressRow = {
  category: string
  value: number
  fill: string
}

type Props = {
  rows: ProgressRow[]
  total: number
  formatAmount: (value: number) => string
  activeIndex: number | undefined
  onPeek: (index: number) => void
  /** 汇总单槽：收紧行距与图标 */
  compact?: boolean
}

/** @description 图标 | 极细进度条 | 金额 */
export default function DailyExpenseProgressList({
  rows,
  total,
  formatAmount,
  activeIndex,
  onPeek,
  compact = false,
}: Props) {
  return (
    <ul className={compact ? 'space-y-2 pt-0.5' : 'space-y-3.5 pt-1'}>
      {rows.map((row, index) => {
        const ratio = total > 0 ? Math.min(1, row.value / total) : 0
        const amountText = formatAmount(row.value)
        const selected = activeIndex === index
        return (
          <li key={`bar-${row.category}`}>
            <button
              type="button"
              aria-label={`${row.category} ${amountText}`}
              className={`flex w-full items-center transition-opacity duration-100 active:opacity-75 ${
                compact ? 'gap-2' : 'gap-2.5'
              }`}
              style={{ opacity: selected ? 1 : 0.92 }}
              onClick={() => onPeek(index)}
            >
              <span
                className={`flex shrink-0 flex-col items-center justify-center rounded-full ${
                  compact ? 'h-6 w-6' : 'h-8 w-8'
                }`}
                style={{ backgroundColor: `${row.fill}B3` }}
                aria-hidden
              >
                <span
                  className={`font-medium leading-none text-[#475569] ${
                    compact ? 'text-[10px]' : 'text-[11px]'
                  }`}
                >
                  {row.category.slice(0, 1)}
                </span>
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={`truncate text-left font-light text-[#64748b] ${
                    compact ? 'mb-0.5 text-[10px]' : 'mb-1 text-[11px]'
                  }`}
                >
                  {row.category}
                </p>
                <div className="h-0.5 w-full overflow-hidden rounded-full bg-[#f1f5f9]">
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{
                      width: `${Math.max(ratio * 100, ratio > 0 ? 2 : 0)}%`,
                      backgroundColor: row.fill,
                    }}
                  />
                </div>
              </div>
              <span
                className={`shrink-0 font-medium tabular-nums text-[#475569] ${
                  compact ? 'text-[11px]' : 'text-[12px]'
                }`}
              >
                {amountText}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
