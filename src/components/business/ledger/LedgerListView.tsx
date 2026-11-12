/**
 * @file 账本列表区
 * @description 下拉刷新、骨架、空态、跨账本统计入口、卡片列表与多选底栏；原样迁自 LedgerPage。
 */
import PullToRefresh from 'react-simple-pull-to-refresh'
import CrossSpaceStatsEntryCard from '@/components/business/ledger/CrossSpaceStatsEntryCard'
import LedgerCard from '@/components/business/ledger/LedgerCard'
import type { LedgerRow } from '@/components/business/ledger/types'
import {
  PullRefreshHint,
  PullRefreshRefreshing,
} from '@/components/layout/PullRefreshIndicator'
import EmptyState from '@/components/ui/EmptyState'

/** 首屏加载骨架：固定高度，避免半成品标签逐个出现挤布局 */
function LedgerListSkeleton() {
  return (
    <ul className="space-y-2.5" aria-hidden="true">
      {[0, 1, 2].map((key) => (
        <li
          key={key}
          className="rounded-2xl border border-hairline/50 bg-white px-4 py-3.5"
        >
          <div className="flex items-center gap-2">
            <div className="h-4 min-w-0 flex-1 animate-pulse rounded bg-[#ecece8]" />
            <div className="h-4 w-16 shrink-0 animate-pulse rounded-full bg-[#ecece8]" />
          </div>
          <div className="mt-2 h-3 w-20 animate-pulse rounded bg-[#f0f0ee]" />
        </li>
      ))}
    </ul>
  )
}

type Props = {
  rows: LedgerRow[]
  filteredRows: LedgerRow[]
  loading: boolean
  userId: string
  currentSpaceId: string | null
  hasNoOwnedSpace: boolean
  selectMode: boolean
  selectedIds: Set<string>
  batchDeleting: boolean
  filterQuery: string
  onPullRefresh: () => Promise<void>
  onOpenStats: () => void
  onActivate: (space: LedgerRow) => void
  onMore: (space: LedgerRow) => void
  onEnterSelect: (space: LedgerRow) => void
  onToggleSelect: (id: string) => void
  onRequestBatchDelete: () => void
}

/** @description 账本列表 + PTR + 多选删除底栏 */
export default function LedgerListView({
  rows,
  filteredRows,
  loading,
  userId,
  currentSpaceId,
  hasNoOwnedSpace,
  selectMode,
  selectedIds,
  batchDeleting,
  filterQuery,
  onPullRefresh,
  onOpenStats,
  onActivate,
  onMore,
  onEnterSelect,
  onToggleSelect,
  onRequestBatchDelete,
}: Props) {
  return (
    <>
      <PullToRefresh
        onRefresh={onPullRefresh}
        isPullable={!selectMode && !batchDeleting}
        pullingContent={<PullRefreshHint />}
        refreshingContent={<PullRefreshRefreshing />}
        pullDownThreshold={68}
        maxPullDownDistance={96}
        resistance={1.4}
        backgroundColor="transparent"
        className="ledger-ptr min-h-0 flex-1"
      >
        <div className={`space-y-5 px-6 pb-2 ${selectMode ? 'pb-28' : ''}`}>
          {hasNoOwnedSpace ? (
            <p className="rounded-xl border border-[#e8d9a8]/70 bg-[#f7f1da]/70 px-3 py-2 text-[11px] font-light leading-relaxed text-[#8a7a4a]">
              你目前没有自己创建的账本。建议点右上角「+」新建一个私人账本，退出他人账本时也会自动为你保留一个默认账本。
            </p>
          ) : null}

          {!selectMode && rows.length > 0 ? (
            <CrossSpaceStatsEntryCard onClick={onOpenStats} />
          ) : null}

          {loading && rows.length === 0 ? (
            <div key="ledger-loading" className="soft-enter">
              <LedgerListSkeleton />
            </div>
          ) : !loading && rows.length === 0 ? (
            <div key="ledger-empty" className="soft-enter">
              <EmptyState
                illustration="inbox"
                title="还没有账本"
                hint="点右上角「+」新建一个，旅途就从这里开始"
              />
            </div>
          ) : filterQuery.trim() && filteredRows.length === 0 ? (
            <div key="ledger-search-empty" className="soft-enter">
              <EmptyState
                illustration="leaf"
                title="没有找到相关账本"
                hint="换个关键词试试"
              />
            </div>
          ) : (
            <div key="ledger-list" className="soft-enter">
              <ul className="space-y-3">
                {(selectMode ? rows : filteredRows).map((space) => (
                  <li key={space.id}>
                    <LedgerCard
                      space={space}
                      selfUserId={userId}
                      isCurrent={space.id === currentSpaceId}
                      selectMode={selectMode}
                      checked={selectedIds.has(space.id)}
                      onActivate={() => onActivate(space)}
                      onMore={() => onMore(space)}
                      onEnterSelect={() => onEnterSelect(space)}
                      onToggleSelect={() => onToggleSelect(space.id)}
                    />
                  </li>
                ))}
              </ul>
              <p className="pt-4 text-center text-[11px] font-light text-mute">
                没有更多账本了
              </p>
            </div>
          )}
        </div>
      </PullToRefresh>

      {selectMode ? (
        <div
          className="pointer-events-none fixed inset-x-0 z-40 px-4 pb-3"
          style={{ bottom: 'var(--bottom-nav-offset)' }}
        >
          <div className="pointer-events-auto mx-auto max-w-lg rounded-2xl bg-paper/95 px-1 py-1">
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-center rounded-xl border border-[#d4a0a0]/40 bg-[#d4a0a0]/20 text-sm font-light text-[#d4a0a0] transition-opacity active:opacity-70 disabled:opacity-50"
              disabled={batchDeleting || selectedIds.size === 0}
              onClick={onRequestBatchDelete}
            >
              {batchDeleting ? '删除中…' : '删除所选'}
            </button>
          </div>
        </div>
      ) : null}
    </>
  )
}
