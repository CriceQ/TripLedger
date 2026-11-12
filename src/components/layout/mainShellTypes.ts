/**
 * @file MainShell Props 类型
 * @description 从 MainShell 抽出，避免主文件被巨型类型定义撑破体积阈值。
 */
import type { RefObject } from 'react'
import type { ExpenseDraft } from '@/api/expenses'
import type { SpaceInfo } from '@/api/spaces'
import type { ExpenseCopySeed } from '@/components/business/expense/expenseCopySeed'
import type { TabId } from '@/components/layout/BottomNav'
import type { Category, Expense, TransactionType } from '@/types'
import type { TripOverview } from '@/utils/tripOverview'

export type TripChoice = { name: string; dates: string[] }

export type MainShellProps = {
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
  composeCategory: Category | null
  composeTransactionType?: TransactionType | null
  entryCopySeed?: ExpenseCopySeed | null
  entryCopyNonce?: number
  onCopySeedConsumed?: () => void
  onCopyExpense?: (id: string) => void
  selectedTrip: string | null
  listedExpenses: Expense[]
  formRef: RefObject<HTMLDivElement | null>
  onLogout: () => void
  onSelectTrip: (name: string) => void
  onCreateTrip: (name: string, budget?: number | null) => void
  tripBudgets: Record<string, number | null>
  tripCreated: Record<string, string>
  onAddExpense: (draft: ExpenseDraft) => void | boolean | Promise<void | boolean>
  onCancelListForm: () => void
  onUpdateExpense: (draft: ExpenseDraft) => void
  onListAddExpense: (draft: ExpenseDraft) => void
  onCloseTrip: () => void
  onExportListed: () => void
  onAddToTrip: (category?: string, transactionType?: TransactionType) => void
  onEdit: (id: string) => void
  onDeleteExpense: (id: string) => void | Promise<void>
  onDeleteExpenses: (ids: string[]) => Promise<void>
  onExportAll: () => void
  onExportRows: (rows: Expense[]) => void | Promise<void>
  onExportTrip: (tripName: string) => void
  onImportFile: (file: File) => void | Promise<void>
  onOpenTrip: (tripName: string) => void
  onNavigateToTripDetail: (tripName: string) => void
  onTabChange: (tab: TabId) => void
  onRenameTrip: (
    oldName: string,
    newName: string,
    budget?: number | null,
  ) => Promise<void>
  onDeleteTrip: (name: string) => Promise<void>
  onDeleteTrips: (names: string[]) => Promise<void>
  onRefreshTrips: () => Promise<void>
  onMergeExpenses: (rows: Expense[]) => void
}
