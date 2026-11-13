/**
 * @file 日常支出 · 完整排行详情
 * @description 全屏极简列表：左排名 / 中分类·项目 / 右金额；触底按 20 条分页。
 */
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import EmptyState from '@/components/ui/EmptyState'
import { useDailyExpenseRank } from '@/hooks/useDailyExpenseRank'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { useOverlayPresence, OVERLAY_EXIT_MS } from '@/hooks/useOverlayPresence'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import type { DateRange } from '@/utils/dailyLedger'
import { formatDateRangeLabel } from '@/utils/dailyLedger'
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'
import { formatExpenseTime } from '@/utils/formatRecordTime'

type Props = {
  open: boolean
  spaceId: string | null
  dateRange: DateRange
  category?: string
  onClose: () => void
  onEdit: (id: string) => void
}

/** @description 完整排行全屏页 */
export default function DailyExpenseRankSheet({
  open,
  spaceId,
  dateRange,
  category = '',
  onClose,
  onEdit,
}: Props) {
  const { mounted, shown } = useOverlayPresence(open)
  const currencyMode = useCurrencyDisplayMode()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const { items, isLoading, isLoadingMore, hasMore, error, loadMore } =
    useDailyExpenseRank({
      spaceId,
      category,
      dateRange,
      enabled: open,
    })

  useEffect(() => {
    if (!open) return
    return registerModalDismiss(onClose)
  }, [open, onClose])

  // 触底加载下一页：底栏完全进入滚动区后再拉；无更多时取消观察
  useEffect(() => {
    if (!open || !hasMore) return
    const sentinel = sentinelRef.current
    const root = scrollRef.current
    if (!sentinel || !root) return

    let footerFullyVisible = false
    const tryLoad = () => {
      if (isLoadingMore || isLoading || !footerFullyVisible) return
      const atBottom =
        root.scrollTop + root.clientHeight >= root.scrollHeight - 2
      if (!atBottom) return
      void loadMore()
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        const bounds = entry.rootBounds
        if (!entry.isIntersecting || !bounds) {
          footerFullyVisible = false
          return
        }
        const box = entry.boundingClientRect
        footerFullyVisible =
          box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1
        if (footerFullyVisible) tryLoad()
      },
      { root, rootMargin: '0px', threshold: [0, 0.25, 0.5, 0.75, 1] },
    )
    observer.observe(sentinel)
    root.addEventListener('scroll', tryLoad, { passive: true })
    return () => {
      observer.disconnect()
      root.removeEventListener('scroll', tryLoad)
    }
  }, [open, hasMore, isLoadingMore, isLoading, loadMore, items.length])

  if (!mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-[80] flex flex-col">
      <button
        type="button"
        aria-label="关闭"
        className={`absolute inset-0 bg-ink/25 transition-opacity duration-200 ease-out ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="完整支出排行"
        className={`relative z-10 mt-auto flex h-[92%] w-full max-w-lg flex-col self-center rounded-t-2xl bg-paper shadow-[0_-8px_30px_rgba(15,23,42,0.1)] transition-[opacity,transform] duration-200 ease-out ${
          shown
            ? 'translate-y-0 opacity-100'
            : 'translate-y-full opacity-0'
        }`}
        style={{ transitionDuration: `${OVERLAY_EXIT_MS}ms` }}
      >
        <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-line" />
        <header className="flex shrink-0 items-center justify-between gap-3 px-5 pb-2 pt-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">完整支出排行</p>
            <p className="mt-0.5 text-[11px] font-light tabular-nums text-mute">
              {formatDateRangeLabel(dateRange)} · 按金额
            </p>
          </div>
          <button
            type="button"
            className="shrink-0 rounded-full px-3 py-1.5 text-xs font-light text-ink-soft transition-opacity active:opacity-70"
            onClick={onClose}
          >
            关闭
          </button>
        </header>

        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
          {error ? (
            <p className="py-10 text-center text-sm font-light text-mute">
              {error}
            </p>
          ) : isLoading && items.length === 0 ? (
            <p className="py-10 text-center text-sm font-light text-mute">
              加载中…
            </p>
          ) : items.length === 0 ? (
            <EmptyState
              illustration="wallet"
              title="该时段暂无支出"
              hint="换个时间范围，或者先去记一笔"
            />
          ) : (
            <ul className="divide-y divide-hairline/40">
              {items.map((row, index) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 py-3.5 text-left transition-opacity active:opacity-70"
                    onClick={() => {
                      onClose()
                      onEdit(row.id)
                    }}
                  >
                    <span className="w-6 shrink-0 text-center text-xs font-light tabular-nums text-mute-warm-soft">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-light text-ink">
                        {row.category}
                        {row.item?.trim() ? (
                          <span className="text-mute-soft">
                            {' '}
                            · {row.item.trim()}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-[11px] font-light tabular-nums text-mute-warm-soft">
                        {formatExpenseTime(row.date, row.time)}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-medium tabular-nums text-ink-deep">
                      {formatAmountWithCurrency(
                        row.amount,
                        row.currency,
                        currencyMode,
                      )}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div
            ref={sentinelRef}
            className="flex min-h-10 items-center justify-center py-4"
          >
            {isLoadingMore ? (
              <p className="text-[11px] font-light text-stone-300">
                正在加载中...
              </p>
            ) : hasMore ? (
              <p className="text-[11px] font-light text-stone-300">
                ↓ 上滑加载更多
              </p>
            ) : items.length > 0 ? (
              <p className="text-[11px] font-light text-stone-300">
                没有更多记录了
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
