/**
 * @file 跨账本全局统计弹窗：上环下折线 / 空态 / 缺汇率底注
 */
import CenterModal from '@/components/ui/CenterModal'
import EmptyState from '@/components/ui/EmptyState'
import CrossSpacePieSection from '@/components/business/ledger/CrossSpacePieSection'
import CrossSpaceTrendSection from '@/components/business/ledger/CrossSpaceTrendSection'
import type { LedgerRow } from '@/components/business/ledger/types'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useCrossSpaceStats } from '@/hooks/useCrossSpaceStats'

type Props = {
  open: boolean
  spaces: LedgerRow[]
  userId: string
  onClose: () => void
}

function LoadingBlock() {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 py-8">
      <div
        className="h-7 w-7 animate-spin rounded-full border-2 border-hairline/40 border-t-mute-soft"
        aria-hidden
      />
      <p className="text-xs font-light text-mute-warm-soft">汇总中…</p>
    </div>
  )
}

/** 打开后才拉数；无半年消费则空态文案，有缺汇率则底注弱提示 */
export default function CrossSpaceStatsModal({
  open,
  spaces,
  userId,
  onClose,
}: Props) {
  const { status, error, baseCurrency, stats } = useCrossSpaceStats(
    open,
    spaces,
    userId,
  )
  const currencyMode = useCurrencyDisplayMode()

  return (
    <CenterModal
      open={open}
      title="全局数据统计"
      onClose={onClose}
      showFooter={false}
      size="lg"
    >
      <div className="max-h-[min(78dvh,560px)] overflow-y-auto px-4 pb-5 pt-2">
        {status === 'loading' || status === 'idle' ? <LoadingBlock /> : null}

        {status === 'error' ? (
          <p className="py-10 text-center text-sm font-light text-mute-warm-soft">
            {error || '加载失败'}
          </p>
        ) : null}

        {status === 'ready' && stats.isEmpty ? (
          <EmptyState
            illustration="wallet"
            title="最近半年都很安静"
            hint="跨账本还没有可汇总的消费"
          />
        ) : null}

        {status === 'ready' && !stats.isEmpty ? (
          <>
            <CrossSpacePieSection
              rows={stats.pie}
              grandTotal={stats.grandTotal}
              baseCurrency={baseCurrency}
              currencyMode={currencyMode}
            />
            <div className="my-4 h-px bg-[#f0f0ee]" />
            <CrossSpaceTrendSection
              trend={stats.trend}
              series={stats.series}
            />
            {stats.skippedMissingRate ? (
              <p className="mt-4 text-center text-[10px] font-light text-mute">
                部分币种缺汇率已忽略
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </CenterModal>
  )
}
