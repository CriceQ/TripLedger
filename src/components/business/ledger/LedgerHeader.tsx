/**
 * @file 账本页顶栏
 * @description 普通态标题 / 搜索态 / 多选态三态切换；样式与交互原样迁自 LedgerPage。
 */
import {
  HeaderActionGroup,
  HeaderCreateButton,
  InlineSearchField,
  SearchToggle,
} from '@/components/ui/InlineSearch'

type Props = {
  selectMode: boolean
  selectedCount: number
  totalCount: number
  searchOpen: boolean
  searchQuery: string
  /** 副标题用：过滤后数量 / 总数量 */
  rowCount: number
  filteredCount: number
  filterActive: boolean
  onToggleSelectAll: () => void
  onExitSelectMode: () => void
  onSearchChange: (value: string) => void
  onSearchCancel: () => void
  onOpenSearch: () => void
  onOpenAddMenu: () => void
}

/** @description 账本页 sticky 顶栏 */
export default function LedgerHeader({
  selectMode,
  selectedCount,
  totalCount,
  searchOpen,
  searchQuery,
  rowCount,
  filteredCount,
  filterActive,
  onToggleSelectAll,
  onExitSelectMode,
  onSearchChange,
  onSearchCancel,
  onOpenSearch,
  onOpenAddMenu,
}: Props) {
  return (
    <header
      className="z-40 w-full shrink-0 space-y-1 bg-canvas px-6 pb-2"
      style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
    >
      {selectMode ? (
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <h1 className="font-sans text-xl font-extralight tracking-wide text-ink">
              已选择 {selectedCount} 项
            </h1>
            <button
              type="button"
              className="shrink-0 text-sm font-light text-ink-soft transition-opacity active:opacity-60"
              onClick={onToggleSelectAll}
            >
              {selectedCount === totalCount && totalCount > 0 ? '取消全选' : '全选'}
            </button>
          </div>
          <button
            type="button"
            className="shrink-0 px-1 text-sm font-light text-mute-warm transition-opacity active:opacity-60"
            onClick={onExitSelectMode}
          >
            取消
          </button>
        </div>
      ) : searchOpen ? (
        <InlineSearchField
          query={searchQuery}
          placeholder="搜索账本或群主"
          onChange={onSearchChange}
          onCancel={onSearchCancel}
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <h1 className="min-w-0 font-sans text-2xl font-extralight tracking-wide text-ink">
              我的账本
            </h1>
            <HeaderActionGroup>
              <SearchToggle onClick={onOpenSearch} />
              <HeaderCreateButton
                label="新建账本"
                aria-label="新建或加入账本"
                onClick={onOpenAddMenu}
              />
            </HeaderActionGroup>
          </div>
          <p className="truncate text-xs font-light text-mute-soft">
            {rowCount > 0
              ? `共 ${filterActive ? filteredCount : rowCount} 本 · 切换与共享`
              : '新建或加入账本'}
          </p>
        </>
      )}
    </header>
  )
}
