/**
 * @file 账单控制器组合入口
 * @description 组合 sync（拉取/订阅/pending）与 mutations（CRUD/导入导出），对外 API 与拆分前一致。
 */
import { useExpenseMutations } from '@/hooks/expense/useExpenseMutations'
import { useExpenseSync } from '@/hooks/expense/useExpenseSync'
import type { UseExpensesControllerArgs } from '@/hooks/expense/types'

export type { UseExpensesControllerArgs } from '@/hooks/expense/types'

/**
 * 账单 CRUD、pending 合并同步、编辑态跳转、导入导出，以及按账本拉取并订阅实时事件。
 */
export function useExpensesController(args: UseExpensesControllerArgs) {
  const sync = useExpenseSync({
    currentSpaceId: args.currentSpaceId,
    spaceType: args.spaceType,
    spaceReady: args.spaceReady,
    bootNonce: args.bootNonce,
    onSessionExpired: args.onSessionExpired,
    setSelectedTrip: args.setSelectedTrip,
    setSavedTrips: args.setSavedTrips,
    setTripBudgets: args.setTripBudgets,
    setTripCreated: args.setTripCreated,
    readNavState: args.readNavState,
    setLoading: args.setLoading,
    setLoadError: args.setLoadError,
  })

  const mutations = useExpenseMutations({
    currentSpaceId: args.currentSpaceId,
    spaceType: args.spaceType,
    onSessionExpired: args.onSessionExpired,
    editingId: args.editingId,
    selectedTrip: args.selectedTrip,
    setEditingId: args.setEditingId,
    setListComposer: args.setListComposer,
    setComposeCategory: args.setComposeCategory,
    setComposeTransactionType: args.setComposeTransactionType,
    setSelectedTrip: args.setSelectedTrip,
    setActiveTab: args.setActiveTab,
    formRef: args.formRef,
    chooseTrip: args.chooseTrip,
    setSavedTrips: args.setSavedTrips,
    expenses: sync.expenses,
    setExpenses: sync.setExpenses,
  })

  return {
    expenses: sync.expenses,
    setExpenses: sync.setExpenses,
    expensesLoading: sync.expensesLoading,
    ...mutations,
  }
}
