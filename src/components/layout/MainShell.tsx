import type { RefObject } from 'react'
import type { ExpenseDraft } from '@/api/expenses'
import type { SpaceInfo } from '@/api/spaces'
import BottomNav from '@/components/layout/BottomNav'
import type { TabId } from '@/components/layout/BottomNav'
import ExpenseForm from '@/components/business/expense/ExpenseForm'
import LedgerPage from '@/pages/LedgerPage'
import Settings from '@/pages/Settings'
import TripCovers from '@/components/business/TripCovers'
import type { TripOverview } from '@/utils/tripOverview'
import type { Expense } from '@/types'
import { EntryHeader } from '@/components/layout/EntryHeader'
import { FootprintHeader } from '@/components/layout/FootprintHeader'
import { TripDetail } from '@/pages/TripDetail'
import { VerifyBanner } from '@/components/layout/VerifyBanner'

type TripChoice = { name: string; dates: string[] }

type MainShellProps = {
  spaces: SpaceInfo[]
  currentSpaceId: string | null
  spaceMemberCount: number
  spaceReady: boolean
  loading: boolean
  loadError: string
  onRetry: () => void
  activeTab: TabId
  isKeyboardOpen: boolean
  showTripDetail: boolean
  expenses: Expense[]
  expensesLoading: boolean
  tripChoices: TripChoice[]
  currentTrip: string | null
  entryTripOverview: TripOverview | null
  editing: Expense | undefined
  editingId: string | null
  listComposer: boolean
  selectedTrip: string | null
  listedExpenses: Expense[]
  formRef: RefObject<HTMLDivElement | null>
  onLogout: () => void
  onSelectTrip: (name: string) => void
  onCreateTrip: (name: string) => void
  onAddExpense: (draft: ExpenseDraft) => void
  onCancelListForm: () => void
  onUpdateExpense: (draft: ExpenseDraft) => void
  onListAddExpense: (draft: ExpenseDraft) => void
  onCloseTrip: () => void
  onExportListed: () => void
  onAddToTrip: () => void
  onEdit: (id: string) => void
  onDeleteExpense: (id: string) => void
  onExportAll: () => void
  onImportFile: (file: File) => void
  onOpenTrip: (tripName: string) => void
  onTabChange: (tab: TabId) => void
  onRenameTrip: (oldName: string, newName: string) => Promise<void>
  onDeleteTrip: (name: string) => Promise<void>
}

/**
 * 主界面可视壳：顶栏/Tab 内容区/底栏。状态与请求仍由 App 装配的 hooks 提供。
 */
export function MainShell({
  spaces,
  currentSpaceId,
  spaceMemberCount,
  spaceReady,
  loading,
  loadError,
  onRetry,
  activeTab,
  isKeyboardOpen,
  showTripDetail,
  expenses,
  expensesLoading,
  tripChoices,
  currentTrip,
  entryTripOverview,
  editing,
  editingId,
  listComposer,
  selectedTrip,
  listedExpenses,
  formRef,
  onLogout,
  onSelectTrip,
  onCreateTrip,
  onAddExpense,
  onCancelListForm,
  onUpdateExpense,
  onListAddExpense,
  onCloseTrip,
  onExportListed,
  onAddToTrip,
  onEdit,
  onDeleteExpense,
  onExportAll,
  onImportFile,
  onOpenTrip,
  onTabChange,
  onRenameTrip,
  onDeleteTrip,
}: MainShellProps) {
  return (
    <div className="mx-auto flex h-[100dvh] max-w-lg flex-col overflow-hidden bg-[#f5f5f4] text-[#37352f]">
      {/* 4rem 约等于底栏高度，记一笔页用它留白；7rem 给其它页多留一截，避免最后一条被底栏挡住。键盘打开时底栏隐藏，改为很小的 pb。 */}
      <div
        className={`min-h-0 flex-1 overflow-x-hidden ${
          activeTab === 'entry' || activeTab === 'ledger'
            ? 'flex flex-col overflow-hidden'
            : 'overflow-y-auto overscroll-y-contain'
        } ${
          showTripDetail || activeTab === 'ledger' || activeTab === 'settings'
            ? 'px-0'
            : 'px-6'
        } ${
          activeTab === 'entry'
            ? isKeyboardOpen
              ? 'pb-2'
              : 'pb-[calc(4rem+max(env(safe-area-inset-bottom),var(--sab,0px)))]'
            : isKeyboardOpen
              ? 'pb-6'
              : 'pb-[calc(7rem+max(env(safe-area-inset-bottom),var(--sab,0px)))]'
        }`}
      >
        <div
          key={activeTab}
          className={`page-enter min-h-0 ${
            activeTab === 'entry' || activeTab === 'ledger'
              ? 'flex h-full min-h-0 flex-1 flex-col'
              : ''
          }`}
        >
          {activeTab === 'settings' ? <Settings onLogout={onLogout} /> : null}
          {activeTab === 'ledger' ? <LedgerPage /> : null}
          {activeTab === 'settings' || activeTab === 'ledger' ? null : loadError ? (
            // 1.75rem：无安全区时的顶距兜底；5rem：把错误文案从状态栏下移到接近视觉中心
            <div
              className="space-y-4 pt-20 text-center"
              style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 5rem)' }}
            >
              <p className="text-sm font-light text-[#787774]">加载失败：{loadError}</p>
              <button
                type="button"
                className="text-sm font-light text-[#4a5568] underline-offset-2 active:opacity-70"
                onClick={onRetry}
              >
                点击重试
              </button>
            </div>
          ) : !spaceReady || (loading && !currentSpaceId) ? (
            // 与失败态相同的 1.75rem + 5rem，让「同步中」和「加载失败」停在同一高度。
            <div
              className="space-y-4 text-center"
              style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 5rem)' }}
            >
              <p className="text-sm font-light text-[#787774]">同步中…</p>
              <button
                type="button"
                className="text-sm font-light text-[#4a5568] underline-offset-2 active:opacity-70"
                onClick={onRetry}
              >
                点击重试
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'entry' ? (
                <div
                  className="flex min-h-0 flex-1 flex-col overflow-hidden"
                  // 1.75rem：记一笔页没有 sticky 顶栏时，自己补上状态栏兜底
                  style={{ paddingTop: 'var(--sat, 1.75rem)' }}
                >
                  <div className="shrink-0 space-y-2">
                    <EntryHeader
                      trips={tripChoices.map((trip) => trip.name)}
                      currentTrip={currentTrip}
                      syncing={expensesLoading}
                      onSelectTrip={onSelectTrip}
                      onCreateTrip={onCreateTrip}
                    />
                    <VerifyBanner />
                  </div>
                  <ExpenseForm
                    key="entry-new"
                    fillHeight
                    trips={tripChoices}
                    currentTrip={currentTrip}
                    tripOverview={entryTripOverview}
                    onSubmit={onAddExpense}
                  />
                </div>
              ) : null}
              {activeTab === 'list' ? (
                <div
                  key={editingId ?? (listComposer ? 'compose' : selectedTrip ?? 'overview')}
                  className={
                    selectedTrip && !editing && !listComposer
                      ? 'trip-view flex min-h-full flex-col'
                      : 'trip-view space-y-6'
                  }
                >
                  {editing || listComposer ? (
                    <div
                      className="space-y-6"
                      // 1.75rem：足迹编辑/记一笔同样补状态栏，避免标题钻进刘海
                      style={{ paddingTop: 'var(--sat, 1.75rem)' }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          className="min-h-9 text-sm font-light text-[#787774]"
                          onClick={onCancelListForm}
                        >
                          &lt; 返回
                        </button>
                        <h2 className="text-base font-light text-[#4a5568]">
                          {editing ? '编辑账单' : '记一笔'}
                        </h2>
                        <span className="w-10" aria-hidden="true" />
                      </div>
                      <div ref={formRef}>
                        <ExpenseForm
                          key={editingId ?? `compose-${selectedTrip ?? 'new'}`}
                          initial={editing}
                          trips={tripChoices}
                          currentTrip={selectedTrip ?? currentTrip}
                          onSubmit={editingId ? onUpdateExpense : onListAddExpense}
                        />
                      </div>
                    </div>
                  ) : selectedTrip ? (
                    <TripDetail
                      tripName={selectedTrip}
                      expenses={listedExpenses}
                      onBack={onCloseTrip}
                      onExport={onExportListed}
                      onAdd={onAddToTrip}
                      onEdit={onEdit}
                      onDelete={onDeleteExpense}
                    />
                  ) : (
                    <>
                      <FootprintHeader
                        // 当前 id 在列表里找不到、或名字是空白时显示「未命名账本」，避免页头空白。
                        spaceLabel={
                          String(
                            spaces.find((item) => item.id === currentSpaceId)?.name ?? '',
                          ).trim() || '未命名账本'
                        }
                        memberCount={spaceMemberCount}
                        onExport={onExportAll}
                        onImportFile={onImportFile}
                      />
                      <VerifyBanner />
                      <TripCovers
                        trips={tripChoices}
                        expenses={expenses}
                        onSelect={onOpenTrip}
                        onGoEntry={() => onTabChange('entry')}
                        onRenameTrip={onRenameTrip}
                        onDeleteTrip={onDeleteTrip}
                      />
                    </>
                  )}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
      <BottomNav
        activeTab={activeTab}
        onChange={onTabChange}
        hidden={isKeyboardOpen}
      />
    </div>
  )
}
