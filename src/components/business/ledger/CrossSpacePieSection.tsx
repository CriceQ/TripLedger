/**
 * @file 跨账本环形占比：左环右列表，中心总支出（紧凑单位、无省略）
 */
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import {
  formatAmountWithCurrency,
  formatCompactAmountWithCurrency,
} from '@/utils/currencyDisplay'
import type { CurrencyDisplayMode } from '@/utils/currencyDisplay'
import type { CrossSpacePieRow } from '@/utils/crossSpaceStats'

type Props = {
  rows: CrossSpacePieRow[]
  grandTotal: number
  baseCurrency: string
  currencyMode: CurrencyDisplayMode
}

/** 环心字号：短文案稍大，长文案收成 text-xs，绝不 truncate */
function centerAmountClass(text: string): string {
  const len = text.length
  if (len <= 8) return 'text-sm'
  if (len <= 12) return 'text-xs'
  return 'text-[11px]'
}

/** 环形图 + 极简账本列表（色点 / 名 / 金额 / 占比） */
export default function CrossSpacePieSection({
  rows,
  grandTotal,
  baseCurrency,
  currencyMode,
}: Props) {
  const visible = rows.filter((row) => row.total > 0)
  const totalText = formatCompactAmountWithCurrency(
    grandTotal,
    baseCurrency,
    currencyMode,
  )

  return (
    <section className="px-1">
      <p className="mb-3 text-center text-[11px] font-light text-[#9ca3af]">
        各账本总花销占比
      </p>
      <div className="flex items-center gap-3">
        <div className="pointer-events-none relative h-[132px] w-[132px] shrink-0 select-none [-webkit-tap-highlight-color:transparent] [&_svg]:outline-none">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <Pie
                data={visible}
                dataKey="total"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={42}
                outerRadius={58}
                paddingAngle={5}
                cornerRadius={6}
                stroke="none"
                activeShape={false}
                isAnimationActive={false}
              >
                {visible.map((entry) => (
                  <Cell
                    key={entry.spaceId}
                    fill={entry.color}
                    stroke="none"
                    style={{ outline: 'none' }}
                  />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center px-1.5">
            <p className="text-[9px] font-light leading-none text-[#c4c0ba]">
              总支出
            </p>
            <p
              className={`mt-1 text-center font-medium leading-tight tabular-nums text-[#4a5568] ${centerAmountClass(totalText)}`}
            >
              {totalText}
            </p>
          </div>
        </div>

        <ul className="min-w-0 flex-1 space-y-2">
          {rows.map((row) => (
            <li key={row.spaceId} className="flex items-start gap-2">
              <span
                className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: row.color }}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-light text-[#4a5568]">
                  {row.name}
                </p>
                <p className="mt-0.5 text-[11px] font-light tabular-nums text-[#9ca3af]">
                  {formatAmountWithCurrency(row.total, baseCurrency, currencyMode)}
                  <span className="ml-1.5">{row.percent.toFixed(0)}%</span>
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
