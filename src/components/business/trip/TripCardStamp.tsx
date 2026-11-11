/**
 * @file 邮票风行程卡（左图右文 + 齿孔）
 * @description 短按进明细；长按编辑；「…」菜单；多选点选。
 */
import { useLongPress } from '@/hooks/useLongPress'
import { SelectCheckCircle } from '@/components/ui/SelectModeChrome'
import TripStampMeta from '@/components/business/trip/TripStampMeta'
import TripStampPerfs from '@/components/business/trip/TripStampPerfs'
import { useTripCoverPhoto } from '@/hooks/useTripCoverPhoto'
import {
  useTripCardMoneyModel,
  type TripCardViewProps,
} from '@/components/business/trip/tripCardTypes'

/**
 * @description 复古邮票皮肤：左实景、右排版、canvas 同色圆点齿孔。
 */
export default function TripCardStamp({
  card,
  empty,
  selectMode,
  checked,
  onSelect,
  onLongPress,
  onToggleSelect,
  onMore,
}: TripCardViewProps) {
  const longPress = useLongPress(onLongPress, !selectMode, { fireOnRelease: false })
  const money = useTripCardMoneyModel(card)
  const { bingSrc, svgSrc, photoReady } = useTripCoverPhoto(card.name)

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
          primary={money.primary}
          secondary={money.secondary}
          baseTotalHint={money.baseTotalHint}
          baseCurrency={money.baseCurrency}
          currencyMode={money.currencyMode}
          budgetRatio={money.budgetRatio}
          budgetTone={money.budgetTone}
          barPct={money.barPct}
          onMore={onMore}
        />
      </button>

      <TripStampPerfs />
    </div>
  )
}
