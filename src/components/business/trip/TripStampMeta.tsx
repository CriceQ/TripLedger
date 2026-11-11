/**
 * @file 邮票行程卡 · 右侧复古排版
 * @description 城市名 / 年月 / 金额 / 预算细条 / 更多菜单；不含图片。
 */
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'
import type { CurrencyDisplayMode } from '@/utils/currencyDisplay'
import { formatBaseApprox } from '@/utils/fx'

type BudgetTone = 'safe' | 'warn' | 'danger' | 'neutral'

function budgetBarClass(tone: BudgetTone): string {
  if (tone === 'danger') return 'bg-rose-400'
  if (tone === 'warn') return 'bg-amber-400'
  if (tone === 'safe') return 'bg-emerald-400'
  return 'bg-hairline'
}

function MoreIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  )
}

function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** 预算进度色档：&lt;50 绿 / 50–90 橙 / ≥90 红 */
export function stampBudgetTone(ratio: number | null): BudgetTone {
  if (ratio == null) return 'neutral'
  if (ratio >= 0.9) return 'danger'
  if (ratio >= 0.5) return 'warn'
  return 'safe'
}

/**
 * @description 邮票卡右侧信息区（暖白底 + 衬线城市名）。
 */
export default function TripStampMeta({
  city,
  period,
  empty,
  selectMode,
  primary,
  secondary,
  baseTotalHint,
  baseCurrency,
  currencyMode,
  budgetRatio,
  budgetTone: tone,
  barPct,
  onMore,
}: {
  city: string
  period: string
  empty: boolean
  selectMode: boolean
  primary: { currency: string; amount: number } | undefined
  secondary: { currency: string; amount: number }[]
  baseTotalHint: number | null
  baseCurrency: string
  currencyMode: CurrencyDisplayMode
  budgetRatio: number | null
  budgetTone: BudgetTone
  barPct: number
  onMore: () => void
}) {
  return (
    <div className="relative flex h-full min-w-0 flex-1 flex-col justify-between bg-paper px-3 py-2.5 text-ink-deep">
      <div className="flex items-start justify-between gap-1">
        <div className="min-w-0">
          <p className="truncate font-serif text-lg leading-tight tracking-[0.12em] text-ink-deep">
            {city}
          </p>
          {!empty ? (
            <p className="mt-1 text-[10px] font-light leading-none tracking-wide text-mute">
              {period || '—'}
            </p>
          ) : null}
        </div>
        {!selectMode ? (
          <span
            role="button"
            tabIndex={0}
            aria-label={`${city} 更多操作`}
            className="-mr-0.5 -mt-0.5 inline-flex shrink-0 items-center justify-center rounded-full p-1 text-mute transition-opacity active:bg-black/5 active:opacity-100"
            onPointerDown={(event) => event.stopPropagation()}
            onPointerMove={(event) => event.stopPropagation()}
            onPointerUp={(event) => event.stopPropagation()}
            onPointerCancel={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onMore()
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                event.stopPropagation()
                onMore()
              }
            }}
          >
            <MoreIcon />
          </span>
        ) : null}
      </div>

      {empty ? (
        <p className="text-xs font-light text-mute-soft">暂无开销</p>
      ) : (
        <div className="min-w-0">
          {primary ? (
            <>
              <p className="truncate text-sm font-medium tabular-nums leading-none tracking-tight text-ink-deep">
                {formatAmountWithCurrency(
                  primary.amount,
                  primary.currency,
                  currencyMode,
                )}
              </p>
              {secondary.length > 0 ? (
                <p className="mt-0.5 truncate text-[10px] font-light tabular-nums text-mute">
                  {secondary
                    .map((item) =>
                      formatAmountWithCurrency(
                        item.amount,
                        item.currency,
                        currencyMode,
                      ),
                    )
                    .join(' · ')}
                </p>
              ) : null}
              {baseTotalHint != null ? (
                <p className="mt-0.5 text-[9px] font-light tabular-nums text-mute-soft">
                  {formatBaseApprox(baseTotalHint, baseCurrency, currencyMode)}
                </p>
              ) : null}
              {budgetRatio != null ? (
                <div
                  className="mt-1.5 h-[2px] w-full overflow-hidden rounded-full bg-hairline/60"
                  title={`预算 ${Math.round(budgetRatio * 100)}%`}
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${budgetBarClass(tone)}`}
                    style={{ width: `${barPct}%` }}
                  />
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      )}

      {!selectMode && !empty ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2.5 right-2 text-mute-warm-soft"
        >
          <ChevronIcon />
        </span>
      ) : null}
    </div>
  )
}
