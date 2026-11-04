/**
 * @file 单张行程封面
 * @description 空行程用虚线卡；有账时叠照片、底部白雾和合计。长按不进明细。
 */
import { useEffect, useState } from 'react'
import { useLongPress } from '@/hooks/useLongPress'
import {
  bingScenicUrl,
  extractCityKeyword,
  loadedScenicUrls,
  preloadScenic,
  svgCoverFor,
} from '@/utils/tripCover'

/**
 * @description 单张行程封面。空行程用虚线卡；有账时叠照片、底部白雾和合计。长按不进明细。
 * @param props.card 已汇总的展示数据
 * @param props.empty 该行程还没有账单
 * @param props.onSelect 短按进入明细
 * @param props.onLongPress 长按打开操作菜单
 * @returns 封面按钮
 */
export default function TripCard({
  card,
  empty,
  onSelect,
  onLongPress,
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
  onSelect: () => void
  onLongPress: () => void
}) {
  const longPress = useLongPress(onLongPress)
  const primary = card.totals[0]
  const secondary = card.totals.slice(1)
  const cityKeyword = extractCityKeyword(card.name)
  const bingSrc = bingScenicUrl(cityKeyword)
  const svgSrc = svgCoverFor(card.name)
  const [photoReady, setPhotoReady] = useState(() => loadedScenicUrls.has(bingSrc))

  // 切换行程或关键词时重拉封面；cancelled 丢掉过期 Promise，避免慢图盖住新卡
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

  if (empty) {
    return (
      <button
        type="button"
        className="relative min-h-[140px] w-full overflow-hidden rounded-2xl border border-dashed border-[#d4d4cf]/60 bg-white text-left opacity-70 shadow-[0_4px_16px_rgba(0,0,0,0.03)] transition-opacity duration-300 active:opacity-60 select-none"
        onPointerDown={longPress.onPointerDown}
        onPointerMove={longPress.onPointerMove}
        onPointerUp={longPress.onPointerUp}
        onPointerLeave={longPress.onPointerLeave}
        onPointerCancel={longPress.onPointerCancel}
        onClickCapture={(event) => {
          // 长按松手会补一次 click；先吞掉，避免打开菜单同时又进明细
          if (longPress.suppressClickAfterLongPress(event)) return
        }}
        onClick={(event) => {
          if (longPress.suppressClickAfterLongPress(event)) return
          onSelect()
        }}
      >
        <div className="relative z-20 flex h-full min-h-[140px] w-full flex-col justify-between p-5">
          <p className="truncate text-base font-light text-[#4a5568]">{card.city}</p>
          <p className="text-sm font-light text-[#9ca3af]">暂无开销</p>
        </div>
      </button>
    )
  }

  return (
    <button
      type="button"
      className="relative block min-h-[140px] w-full overflow-hidden rounded-2xl border border-white/40 bg-transparent p-0 text-left shadow-[0_4px_18px_rgba(0,0,0,0.08)] transition-opacity duration-300 active:opacity-80 select-none"
      onPointerDown={longPress.onPointerDown}
      onPointerMove={longPress.onPointerMove}
      onPointerUp={longPress.onPointerUp}
      onPointerLeave={longPress.onPointerLeave}
      onPointerCancel={longPress.onPointerCancel}
      onClickCapture={(event) => {
        // 长按松手会补一次 click；先吞掉，避免打开菜单同时又进明细
        if (longPress.suppressClickAfterLongPress(event)) return
      }}
      onClick={(event) => {
        if (longPress.suppressClickAfterLongPress(event)) return
        onSelect()
      }}
    >
      {/* z-0：全幅照片。URL 在重挂载后仍被记住，返回明细不会丢图 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 bg-cover bg-center bg-no-repeat transition-opacity duration-300"
        style={{
          backgroundImage: `url("${photoReady ? bingSrc : svgSrc}")`,
          // 照片未就绪时改垫 SVG，并降到 0.35，文字仍可读；成功后满不透明
          opacity: photoReady ? 1 : 0.35,
        }}
      />

      {/* z-10：只在底部加白雾，顶部风景保持清晰 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-white/90 via-white/30 to-transparent"
      />

      {/* z-20：文字内容层，盖在照片和雾之上 */}
      <div className="relative z-20 flex h-full min-h-[140px] w-full flex-col justify-between p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 truncate text-base font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
            {card.city}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            {card.hasPending ? (
              <span
                className="pending-dot h-1.5 w-1.5 rounded-full bg-[#e8c4a0]"
                title="含待同步"
                aria-label="含待同步"
              />
            ) : null}
            <p className="rounded-md px-2 py-0.5 text-xs font-light text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
              {card.period || '—'}
            </p>
          </div>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 text-left">
            {primary ? (
              <>
                <p className="flex items-baseline gap-1">
                  <span className="text-xs font-medium tracking-wide text-[#374151]">
                    {primary.currency}
                  </span>
                  {/* 金额固定两位小数，和账单录入精度一致 */}
                  <span className="text-3xl font-medium leading-none tracking-tight tabular-nums text-[#111827]">
                    {primary.amount.toFixed(2)}
                  </span>
                </p>
                {secondary.length > 0 ? (
                  <p className="mt-1 text-xs font-medium text-[#4b5563]">
                    {secondary
                      .map((item) => `${item.currency} ${item.amount.toFixed(2)}`)
                      .join(' · ')}
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
          <span className="shrink-0 text-xs font-medium text-[#4b5563]">查看明细 →</span>
        </div>
      </div>
    </button>
  )
}
