/**
 * @file 单张行程封面
 * @description 空行程用虚线卡；有账时叠照片、底部白雾和合计。长按进多选；「…」打开单卡菜单。
 */
import { useEffect, useState } from 'react'
import { useLongPress } from '@/hooks/useLongPress'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { SelectCheckCircle } from '@/components/ui/SelectModeChrome'
import {
  bingScenicUrl,
  extractCityKeyword,
  loadedScenicUrls,
  preloadScenic,
  svgCoverFor,
} from '@/utils/tripCover'
import {
  currencyLabel,
  formatAmountWithCurrency,
} from '@/utils/currencyDisplay'

function MoreIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  )
}

/**
 * @description 单张行程封面。长按进多选；短按进明细（或切换选中）。
 * 多选时保留明信片排版，勾选叠在左上角。
 */
export default function TripCard({
  card,
  empty,
  selectMode,
  checked,
  onSelect,
  onEnterSelect,
  onToggleSelect,
  onMore,
}: {
  card: {
    name: string
    city: string
    period: string
    count: number
    totals: { currency: string; amount: number }[]
    hasPending: boolean
  }
  empty: boolean
  selectMode: boolean
  checked: boolean
  onSelect: () => void
  onEnterSelect: () => void
  onToggleSelect: () => void
  onMore: () => void
}) {
  const longPress = useLongPress(onEnterSelect, !selectMode, { fireOnRelease: false })
  const currencyMode = useCurrencyDisplayMode()
  const primary = card.totals[0]
  const secondary = card.totals.slice(1)
  const cityKeyword = extractCityKeyword(card.name)
  const bingSrc = bingScenicUrl(cityKeyword)
  const svgSrc = svgCoverFor(card.name)
  const [photoReady, setPhotoReady] = useState(() => loadedScenicUrls.has(bingSrc))

  useEffect(() => {
    let cancelled = false
    if (loadedScenicUrls.has(bingSrc)) {
      setPhotoReady(true)
      return
    }
    setPhotoReady(false)
    void preloadScenic(bingSrc).then((ok) => {
      if (!cancelled) setPhotoReady(ok)
    })
    return () => {
      cancelled = true
    }
  }, [bingSrc])

  const shellClass = empty
    ? 'relative min-h-[140px] w-full overflow-hidden rounded-2xl border border-dashed border-[#d4d4cf]/60 bg-white text-left opacity-70 shadow-[0_4px_16px_rgba(0,0,0,0.03)] transition-opacity duration-300 active:opacity-60 select-none'
    : 'relative block min-h-[140px] w-full overflow-hidden rounded-2xl border border-white/40 bg-transparent p-0 text-left shadow-[0_4px_18px_rgba(0,0,0,0.08)] transition-opacity duration-300 active:opacity-80 select-none'

  return (
    <div
      className={shellClass}
      onPointerDown={longPress.onPointerDown}
      onPointerMove={longPress.onPointerMove}
      onPointerUp={longPress.onPointerUp}
      onPointerLeave={longPress.onPointerLeave}
      onPointerCancel={longPress.onPointerCancel}
    >
      {!empty ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 bg-cover bg-center bg-no-repeat transition-opacity duration-300"
            style={{
              backgroundImage: `url("${photoReady ? bingSrc : svgSrc}")`,
              opacity: photoReady ? 1 : 0.35,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-white/90 via-white/30 to-transparent"
          />
        </>
      ) : null}

      {selectMode && checked ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[15] bg-[#1e293b]/20"
        />
      ) : null}

      {selectMode ? (
        <span className="pointer-events-none absolute left-3 top-3 z-30">
          <SelectCheckCircle checked={checked} />
        </span>
      ) : null}

      <button
        type="button"
        className="relative z-20 flex h-full min-h-[140px] w-full flex-col justify-between p-5 text-left"
        onClick={(event) => {
          if (longPress.suppressClickAfterLongPress(event)) return
          if (selectMode) {
            onToggleSelect()
            return
          }
          onSelect()
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <p
            className={`min-w-0 truncate text-base ${
              empty
                ? 'font-light text-[#4a5568]'
                : 'font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]'
            }`}
          >
            {card.city}
          </p>
          <div className="flex shrink-0 items-center gap-1">
            {card.hasPending && !empty ? (
              <span
                className="pending-dot h-1.5 w-1.5 rounded-full bg-[#e8c4a0]"
                title="含待同步"
                aria-label="含待同步"
              />
            ) : null}
            {!empty ? (
              <p className="rounded-md px-2 py-0.5 text-xs font-light text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                {card.period || '—'}
              </p>
            ) : null}
            {!selectMode ? (
              <span
                role="button"
                tabIndex={0}
                aria-label={`${card.city} 更多操作`}
                className={`flex items-center justify-center rounded-full p-1.5 transition-colors active:bg-black/10 ${
                  empty ? 'text-[#94a3b8]' : 'text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]'
                }`}
                onClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  if (longPress.suppressClickAfterLongPress(event)) return
                  onMore()
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  event.stopPropagation()
                  onMore()
                }}
              >
                <MoreIcon />
              </span>
            ) : null}
          </div>
        </div>

        {empty ? (
          <p className="text-sm font-light text-[#9ca3af]">暂无开销</p>
        ) : (
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0 text-left">
              {primary ? (
                <>
                  <p className="flex items-baseline gap-1">
                    <span className="text-xs font-medium tracking-wide text-[#374151]">
                      {currencyLabel(primary.currency, currencyMode)}
                    </span>
                    <span className="text-3xl font-medium leading-none tracking-tight tabular-nums text-[#111827]">
                      {primary.amount.toFixed(2)}
                    </span>
                  </p>
                  {secondary.length > 0 ? (
                    <p className="mt-1 text-xs font-medium text-[#4b5563]">
                      {secondary
                        .map((item) =>
                          formatAmountWithCurrency(item.amount, item.currency, currencyMode),
                        )
                        .join(' · ')}
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>
            {!selectMode ? (
              <span className="shrink-0 text-xs font-medium text-[#4b5563]">查看明细 →</span>
            ) : null}
          </div>
        )}
      </button>
    </div>
  )
}
