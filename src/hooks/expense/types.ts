/**
 * @file 账单控制器共享参数类型
 * @description useExpenseSync / useExpenseMutations / useExpensesController 共用，避免循环依赖与重复声明。
 */
import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { TabId } from '@/components/layout/BottomNav'
import type { NavState } from '@/hooks/useAppNavigation'
import type { Category, SpaceType, TransactionType } from '@/types'

/** 账单控制器入参（对外组合 Hook 与子 Hook 共用） */
export type UseExpensesControllerArgs = {
  currentSpaceId: string | null
  /** 当前账本类型：导入导出路由日常/旅行两套模板 */
  spaceType: SpaceType
  spaceReady: boolean
  bootNonce: number
  onSessionExpired: () => void
  editingId: string | null
  selectedTrip: string | null
  setEditingId: Dispatch<SetStateAction<string | null>>
  setListComposer: Dispatch<SetStateAction<boolean>>
  setComposeCategory: Dispatch<SetStateAction<Category | null>>
  setComposeTransactionType: Dispatch<SetStateAction<TransactionType | null>>
  setSelectedTrip: Dispatch<SetStateAction<string | null>>
  setActiveTab: Dispatch<SetStateAction<TabId>>
  formRef: RefObject<HTMLDivElement | null>
  chooseTrip: (name: string | null) => void
  setSavedTrips: Dispatch<SetStateAction<string[]>>
  setTripBudgets: Dispatch<SetStateAction<Record<string, number | null>>>
  setTripCreated: Dispatch<SetStateAction<Record<string, string>>>
  readNavState: () => NavState | null
  setLoading: Dispatch<SetStateAction<boolean>>
  setLoadError: Dispatch<SetStateAction<string>>
}
