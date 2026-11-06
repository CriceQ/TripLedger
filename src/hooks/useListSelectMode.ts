/**
 * @file 通用列表多选（「管理」进选、全选、history/返回键拦截）
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { registerSelectModeCancel } from '@/hooks/selectModeGate'

type UseListSelectModeArgs = {
  /** 当前可选 id 列表（切换筛选后以这份为准做全选） */
  itemIds: string[]
  /** history.state.shilv 标记，避免与其它多选帧冲突 */
  historyKey: string
  /** 进入多选时的额外收尾（关菜单等） */
  onEnterSideEffects?: () => void
}

/**
 * @description 「管理」进多选、全选与返回键闸门；删除确认由调用方处理。
 */
export function useListSelectMode({
  itemIds,
  historyKey,
  onEnterSideEffects,
}: UseListSelectModeArgs) {
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [batchDeleting, setBatchDeleting] = useState(false)
  const selectHistoryPushed = useRef(false)

  const selectedCount = useMemo(() => {
    let count = 0
    for (const id of selectedIds) {
      if (itemIds.includes(id)) count += 1
    }
    return count
  }, [itemIds, selectedIds])

  const allSelected =
    itemIds.length > 0 && itemIds.every((id) => selectedIds.has(id))

  function clearSelectUi() {
    setSelectMode(false)
    setSelectedIds(new Set())
    setConfirmOpen(false)
    const wasPushed = selectHistoryPushed.current
    selectHistoryPushed.current = false
    const state = window.history.state as { shilv?: string } | null
    if (wasPushed && state?.shilv === historyKey) {
      window.history.replaceState({ shilv: 'guard' }, '')
    }
  }

  function exitSelectMode() {
    clearSelectUi()
  }

  /** 进入多选；可预勾一项，不传则空选（顶部「管理」入口） */
  function enterSelectMode(id?: string) {
    onEnterSideEffects?.()
    setSelectMode(true)
    setSelectedIds(id ? new Set([id]) : new Set())
    setConfirmOpen(false)
    if (!selectHistoryPushed.current) {
      selectHistoryPushed.current = true
      window.history.pushState({ shilv: historyKey }, '')
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    if (itemIds.length === 0) return
    if (allSelected) {
      setSelectedIds(new Set())
      return
    }
    setSelectedIds(new Set(itemIds))
  }

  useEffect(() => {
    if (!selectMode) {
      registerSelectModeCancel(null)
      return
    }
    registerSelectModeCancel(() => {
      clearSelectUi()
    })
    return () => registerSelectModeCancel(null)
  }, [selectMode, historyKey])

  // 列表变短时清掉已不存在的选中项
  useEffect(() => {
    if (!selectMode) return
    setSelectedIds((prev) => {
      const next = new Set<string>()
      for (const id of prev) {
        if (itemIds.includes(id)) next.add(id)
      }
      return next.size === prev.size ? prev : next
    })
  }, [itemIds, selectMode])

  return {
    selectMode,
    selectedIds,
    selectedCount,
    allSelected,
    confirmOpen,
    setConfirmOpen,
    batchDeleting,
    setBatchDeleting,
    exitSelectMode,
    enterSelectMode,
    toggleSelect,
    toggleSelectAll,
  }
}
