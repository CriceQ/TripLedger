/**
 * @file 单张行程封面（复古邮票：左图右文）
 * @description
 * 短按进明细；长按打开单条编辑；「…」打开单卡菜单；多选时点选切换勾选。
 * 齿孔用 canvas 同色圆点障眼法（TripStampPerfs），禁用 mask / 复杂滤镜。
 */
import { useEffect, useState } from 'react'
import { useLongPress } from '@/hooks/useLongPress'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import { SelectCheckCircle } from '@/components/ui/SelectModeChrome'
import TripStampMeta, {
  stampBudgetTone,
} from '@/components/business/trip/TripStampMeta'
import TripStampPerfs from '@/components/business/trip/TripStampPerfs'
import {
  bingScenicUrl,
  extractCityKeyword,
  loadedScenicUrls,
  preloadScenic,
  svgCoverFor,
} from '@/utils/tripCover'
import { sumToBase } from '@/utils/fx'

/**
 * @description 邮票行程卡。整卡可点；右上「…」进菜单；多选时点选。
 */
export default function TripCard({
  card,
  empty,
  selectMode,
  checked,
  onSelect,
  onLongPress,
  onToggleSelect,
  onMore,
}: {
  card: {
    name: string
    city: string
    period: string
    count: number
    totals: { currency: string; amount: number }[]
    /** 正数预算（基准币）；无预算不显示细进度条 */
    budget: number | null
    hasPending: boolean
  }
  empty: boolean
  selectMode: boolean
  checked: boolean
  onSelect: () => void
  onLongPress: () => void
  onToggleSelect: () => void
  onMore: () => void
}) {
  const longPress = useLongPress(onLongPress, !selectMode, { fireOnRelease: false })
  const currencyMode = useCurrencyDisplayMode()
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()
  const primary = card.totals[0]
  const secondary = card.totals.slice(1)
  const hasForeignTotal = card.totals.some(
    (row) => row.currency.trim().toUpperCase() !== baseCurrency.trim().toUpperCase(),
  )
  const convertedTotal =
    card.totals.length > 0 ? sumToBase(card.totals, baseCurrency, rates) : null
  const baseTotalHint =
    hasForeignTotal && convertedTotal != null ? convertedTotal : null
  const budget = card.budget != null && card.budget > 0 ? card.budget : null
  const budgetRatio =
    budget != null && convertedTotal != null ? convertedTotal / budget : null
  const tone = stampBudgetTone(budgetRatio)
  const barPct =
    budgetRatio == null ? 0 : Math.min(100, Math.max(0, budgetRatio) * 100)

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

  return (
    <div
      data-trip-card={card.name}
      className="relative"
      onPointerDown={longPress.onPointerDown}
      onPointerMove={longPress.onPointerMove}
      onPointerUp={longPress.onPointerUp}
      onPointerLeave={longPress.onPointerLeave}
      onPointerCancel={longPress.onPointerCancel}
    >
      {/* 内容层：正常裁切，禁止 mask */}
      <button
        type="button"
        className={`relative z-0 flex h-36 w-full overflow-hidden bg-white p-0 text-left shadow-paper select-none transition-opacity duration-300 active:opacity-80 ${
          empty ? 'opacity-75' : ''
        }`}
        onClick={(event) => {
          if (longPress.suppressClickAfterLongPress(event)) return
          if (selectMode) {
            onToggleSelect()
            return
          }
          onSelect()
        }}
      >
        <div className="relative h-full w-[58%] shrink-0 overflow-hidden bg-line-soft">
          {!empty ? (
            <>
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-opacity duration-300"
                style={{
                  backgroundImage: `url("${photoReady ? bingSrc : svgSrc}")`,
                  opacity: photoReady ? 1 : 0.4,
                }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-black/25 to-transparent"
              />
            </>
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 border border-dashed border-hairline/50 bg-paper"
            />
          )}

          {selectMode ? (
            <span className="absolute left-2 top-2 z-20">
              <SelectCheckCircle checked={checked} />
            </span>
          ) : null}

          {!selectMode && card.hasPending && !empty ? (
            <span className="absolute left-2 top-2 z-20 rounded-sm bg-black/35 px-1.5 py-0.5 text-[9px] font-light leading-none tracking-wide text-white">
              待同步
            </span>
          ) : null}
        </div>

        <TripStampMeta
          city={card.city}
          period={card.period}
          empty={empty}
          selectMode={selectMode}
          primary={primary}
          secondary={secondary}
          baseTotalHint={baseTotalHint}
          baseCurrency={baseCurrency}
          currencyMode={currencyMode}
          budgetRatio={budget != null ? budgetRatio : null}
          budgetTone={tone}
          barPct={barPct}
          onMore={onMore}
        />
      </button>

      {/* 齿孔在 overflow 外，盖住边缘半圆 */}
      <TripStampPerfs />
    </div>
  )
}
