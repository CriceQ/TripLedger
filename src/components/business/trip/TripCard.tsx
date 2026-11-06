/**
 * @file 单张行程封面
 * @description 空行程用虚线卡；有账时叠照片、底部白雾和合计。
 * 短按进明细；长按打开单条编辑；「…」打开单卡菜单；「管理」进多选后点选切换勾选。
 */
import { useEffect, useId, useRef, useState } from 'react'
import { useLongPress } from '@/hooks/useLongPress'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import { SelectCheckCircle } from '@/components/ui/SelectModeChrome'
import {
  bingScenicUrl,
  extractCityKeyword,
  loadedScenicUrls,
  preloadScenic,
  svgCoverFor,
} from '@/utils/tripCover'
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'
import { formatBaseApprox, sumToBase } from '@/utils/fx'

/** Tailwind rounded-2xl = 16px */
const CARD_RADIUS = 16
/** 细边框：淡彩高光，不抢实景明信片 */
const RING_STROKE = 4
/** 流光比进度轨更细，像一颗流星 */
const SHIMMER_STROKE = 2
/** pathLength=100：极短光斑 + 大段空白 */
const SHIMMER_DASH = 2.5
const SHIMMER_GAP = 97.5

type BudgetTone = 'safe' | 'warn' | 'danger' | 'neutral'

/** 纯色分级：&lt;50 绿 / 50–90 橙 / ≥90 或超支 红 */
function budgetTone(ratio: number | null): BudgetTone {
  if (ratio == null) return 'neutral'
  if (ratio >= 0.9) return 'danger'
  if (ratio >= 0.5) return 'warn'
  return 'safe'
}

/** 莫兰迪淡彩描边（半透明，融入实景） */
function budgetRingStroke(tone: BudgetTone): string {
  if (tone === 'danger') return 'rgba(251, 113, 133, 0.8)' // 朱砂红 #fb7185
  if (tone === 'warn') return 'rgba(253, 186, 116, 0.7)' // 暖沙杏 #fdba74
  if (tone === 'safe') return 'rgba(110, 231, 183, 0.6)' // 薄荷绿 #6ee7b7
  return 'rgba(255,255,255,0.45)'
}

function budgetPillToneClass(tone: BudgetTone): string {
  if (tone === 'danger') return 'bg-[#fef2f2]/90 text-[#e11d48]'
  if (tone === 'warn') return 'bg-[#fffbeb]/90 text-[#d97706]'
  if (tone === 'safe') return 'bg-[#ecfdf5]/90 text-[#059669]'
  return 'bg-[#f8fafc]/80 text-[#4a5568]'
}

function budgetPillDotClass(tone: BudgetTone): string {
  if (tone === 'danger') return 'bg-[#e11d48]'
  if (tone === 'warn') return 'bg-[#d97706]'
  if (tone === 'safe') return 'bg-[#059669]'
  return 'bg-[#4a5568]'
}

function MoreIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  )
}

/**
 * @description 单张行程封面。短按进明细；长按单条编辑；多选时点选切换。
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
    /** 正数预算（基准币）；无预算不显示胶囊/进度环 */
    budget: number | null
    hasPending: boolean
  }
  empty: boolean
  selectMode: boolean
  checked: boolean
  onSelect: () => void
  /** 非多选时长按：打开单条编辑 */
  onLongPress: () => void
  onToggleSelect: () => void
  onMore: () => void
}) {
  const shellRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const shimmerMaskId = useId().replace(/:/g, '')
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
  /** 足迹卡仅在有外币且能完整折算时淡显基准合计 */
  const baseTotalHint =
    hasForeignTotal && convertedTotal != null ? convertedTotal : null
  const budget = card.budget != null && card.budget > 0 ? card.budget : null
  /** 预算按折算后的基准币总额对比 */
  const budgetRatio =
    budget != null && convertedTotal != null ? convertedTotal / budget : null
  const budgetOver = budgetRatio != null && budgetRatio > 1
  const budgetUsedPct =
    budgetRatio == null ? 0 : Math.min(999, Math.round(budgetRatio * 100))
  const tone = budgetTone(budgetRatio)
  /** pathLength=100：超支满圈 offset=0；否则按消耗比 */
  const progressLen =
    budgetRatio == null ? 0 : Math.min(100, Math.max(0, budgetRatio) * 100)
  const dashOffset = budgetRatio == null ? 100 : Math.max(0, 100 - progressLen)
  const ringStroke = budgetRingStroke(tone)
  const showBudgetRing = !empty && budget != null && budgetRatio != null && size.w > 0
  const budgetPillText =
    budget == null
      ? ''
      : budgetRatio == null
        ? '已设预算（设置里刷新汇率后显示进度）'
        : budgetOver
          ? `已超支 ${(convertedTotal! - budget).toFixed(2)}`
          : `预算已用 ${budgetUsedPct}%`
  const cityKeyword = extractCityKeyword(card.name)
  const bingSrc = bingScenicUrl(cityKeyword)
  const svgSrc = svgCoverFor(card.name)
  const [photoReady, setPhotoReady] = useState(() => loadedScenicUrls.has(bingSrc))

  useEffect(() => {
    const el = shellRef.current
    if (!el) return
    const sync = () => {
      const rect = el.getBoundingClientRect()
      setSize({ w: Math.round(rect.width), h: Math.round(rect.height) })
    }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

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

  const inset = RING_STROKE / 2
  const ringW = Math.max(0, size.w - RING_STROKE)
  const ringH = Math.max(0, size.h - RING_STROKE)
  const ringRx = Math.max(0, CARD_RADIUS - inset)

  const shellClass = empty
    ? 'relative min-h-[140px] w-full overflow-hidden rounded-2xl border border-dashed border-[#d4d4cf]/60 bg-white text-left opacity-70 shadow-[0_4px_16px_rgba(0,0,0,0.03)] transition-opacity duration-300 active:opacity-60 select-none [transform:translateZ(0)]'
    : 'relative block min-h-[140px] w-full overflow-hidden rounded-2xl border border-white/40 bg-transparent p-0 text-left shadow-[0_4px_18px_rgba(0,0,0,0.08)] transition-opacity duration-300 active:opacity-80 select-none [transform:translateZ(0)]'

  return (
    <div
      ref={shellRef}
      data-trip-card={card.name}
      className={shellClass}
      onPointerDown={longPress.onPointerDown}
      onPointerMove={longPress.onPointerMove}
      onPointerUp={longPress.onPointerUp}
      onPointerLeave={longPress.onPointerLeave}
      onPointerCancel={longPress.onPointerCancel}
    >
      {!empty ? (
        /* 媒体层单独裁圆角：WebView 上父级 overflow 偶发裁不干净 */
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl [transform:translateZ(0)]"
          style={{ WebkitMaskImage: '-webkit-radial-gradient(white, black)' }}
        >
          <div
            className="absolute inset-0 rounded-2xl bg-cover bg-center bg-no-repeat transition-opacity duration-300"
            style={{
              backgroundImage: `url("${photoReady ? bingSrc : svgSrc}")`,
              opacity: photoReady ? 1 : 0.35,
            }}
          />
          {/* 中下部白雾：托住深灰蓝金额，不做成色块 */}
          <div className="absolute inset-0 rounded-2xl bg-gradient-to-t from-white/80 via-white/25 to-transparent" />
          {/* 顶部暗角：托起城市/日期/菜单 */}
          <div className="absolute inset-x-0 top-0 h-16 rounded-t-2xl bg-gradient-to-b from-black/30 via-black/10 to-transparent" />
          {/* 底部暗角：托起白色「查看明细」 */}
          <div className="absolute inset-x-0 bottom-0 h-14 rounded-b-2xl bg-gradient-to-t from-black/30 to-transparent" />
        </div>
      ) : null}

      {showBudgetRing ? (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[25] h-full w-full overflow-hidden rounded-2xl"
          viewBox={`0 0 ${size.w} ${size.h}`}
          preserveAspectRatio="none"
        >
          <defs>
            {/* 遮罩与进度轨同形：流光只出现在已完成段内 */}
            <mask id={`budget-shimmer-mask-${shimmerMaskId}`}>
              <rect
                x={inset}
                y={inset}
                width={ringW}
                height={ringH}
                rx={ringRx}
                ry={ringRx}
                fill="none"
                stroke="#fff"
                strokeWidth={RING_STROKE + 2}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="nonScalingStroke"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={dashOffset}
              />
            </mask>
          </defs>
          {/* 底轨：纯色浅白；non-scaling-stroke 保证长短边同粗 */}
          <rect
            x={inset}
            y={inset}
            width={ringW}
            height={ringH}
            rx={ringRx}
            ry={ringRx}
            fill="none"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="nonScalingStroke"
          />
          {/* 进度轨：纯色分级变色 */}
          <rect
            className="budget-ring-progress"
            x={inset}
            y={inset}
            width={ringW}
            height={ringH}
            rx={ringRx}
            ry={ringRx}
            fill="none"
            stroke={ringStroke}
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="nonScalingStroke"
            pathLength={100}
            strokeDasharray="100"
            strokeDashoffset={dashOffset}
          />
          {/* 流光：半透明白高光，沿进度段滑动 */}
          {progressLen > 0 ? (
            <rect
              className="budget-ring-shimmer"
              x={inset}
              y={inset}
              width={ringW}
              height={ringH}
              rx={ringRx}
              ry={ringRx}
              fill="none"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth={SHIMMER_STROKE}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="nonScalingStroke"
              pathLength={100}
              strokeDasharray={`${SHIMMER_DASH} ${SHIMMER_GAP}`}
              mask={`url(#budget-shimmer-mask-${shimmerMaskId})`}
            />
          ) : null}
        </svg>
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
        className="relative z-20 flex h-full min-h-[140px] w-full flex-col justify-between px-5 py-5 text-left"
        onClick={(event) => {
          if (longPress.suppressClickAfterLongPress(event)) return
          if (selectMode) {
            onToggleSelect()
            return
          }
          onSelect()
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <p
            className={`min-w-0 truncate text-base leading-none ${
              empty
                ? 'font-light text-[#4a5568]'
                : 'font-medium text-white drop-shadow-sm'
            }`}
          >
            {card.city}
          </p>
          {/* 日期与「…」同一 Flex 行，垂直居中，避免绝对定位错位 */}
          <div className="flex shrink-0 items-center gap-2">
            {card.hasPending && !empty ? (
              <span
                className="pending-dot h-1.5 w-1.5 rounded-full bg-[#e8c4a0]"
                title="含待同步"
                aria-label="含待同步"
              />
            ) : null}
            {!empty ? (
              <span className="text-xs font-light leading-none text-white drop-shadow-sm">
                {card.period || '—'}
              </span>
            ) : null}
            {!selectMode ? (
              <span
                role="button"
                tabIndex={0}
                aria-label={`${card.city} 更多操作`}
                className={`-mr-1 inline-flex items-center justify-center rounded-full p-1 leading-none opacity-90 transition-opacity active:bg-black/10 active:opacity-100 ${
                  empty ? 'text-[#94a3b8]' : 'text-white drop-shadow-sm'
                }`}
                onPointerDown={(event) => {
                  event.stopPropagation()
                }}
                onPointerMove={(event) => {
                  event.stopPropagation()
                }}
                onPointerUp={(event) => {
                  event.stopPropagation()
                }}
                onPointerCancel={(event) => {
                  event.stopPropagation()
                }}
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
        </div>

        {empty ? (
          <p className="text-sm font-light text-[#9ca3af]">暂无开销</p>
        ) : (
          <div className="min-w-0 text-left">
            {primary ? (
              <>
                <p className="text-3xl font-medium leading-none tracking-tight tabular-nums text-[#1e293b] drop-shadow-[0_1px_2px_rgba(255,255,255,0.8)]">
                  {formatAmountWithCurrency(
                    primary.amount,
                    primary.currency,
                    currencyMode,
                  )}
                </p>
                {secondary.length > 0 ? (
                  <p className="mt-1 text-xs font-medium text-[#475569] drop-shadow-[0_1px_1px_rgba(255,255,255,0.7)]">
                    {secondary
                      .map((item) =>
                        formatAmountWithCurrency(item.amount, item.currency, currencyMode),
                      )
                      .join(' · ')}
                  </p>
                ) : null}
                {/* 胶囊与「查看明细」同一行垂直居中，左侧与城市名同 px-5 对齐 */}
                <div className="mt-2 flex min-w-0 items-center justify-between gap-3">
                  {budgetPillText ? (
                    <span
                      className={`inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2.5 py-1 text-[11px] font-medium tabular-nums leading-none transition-colors duration-300 ${budgetPillToneClass(tone)}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-[5px] w-[5px] shrink-0 rounded-full transition-colors duration-300 ${budgetPillDotClass(tone)}`}
                      />
                      {budgetPillText}
                    </span>
                  ) : (
                    <span />
                  )}
                  {!selectMode ? (
                    <span className="shrink-0 text-xs font-medium text-white drop-shadow-sm">
                      查看明细 →
                    </span>
                  ) : null}
                </div>
                {baseTotalHint != null ? (
                  <p className="mt-1.5 text-[10px] font-light tabular-nums text-[#64748b]">
                    {formatBaseApprox(baseTotalHint, baseCurrency, currencyMode)}
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        )}
      </button>
    </div>
  )
}
