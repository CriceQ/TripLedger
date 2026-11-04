/**
 * @file 账本列表多选模式（含返回键闸门与批量删除）
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { batchDissolvePrivateSpaces } from '@/api/spaces'
import type { LedgerRow } from '@/components/business/ledger/types'
import { isSharedLedger } from '@/components/business/ledger/types'
import { showToast } from '@/components/ui/Toast'
import { registerLedgerSelectCancel } from '@/hooks/ledgerSelectGate'

type UseLedgerSelectModeArgs = {
  rows: LedgerRow[]
  userId: string
  currentSpaceId: string | null
  myOwnedSpacesCount: number
  refreshSpaces: (preferredSpaceId?: string | null) => void | Promise<void>
  loadRows: (opts?: { silent?: boolean }) => Promise<void>
  openLastOwnedGuard: (kind: 'danger' | 'transfer') => void
  onEnterSelectSideEffects: () => void
}

/**
 * @description 长按多选、全选、批量删除与 history/返回键拦截
 */
export function useLedgerSelectMode({
  rows,
  userId,
  currentSpaceId,
  myOwnedSpacesCount,
  refreshSpaces,
  loadRows,
  openLastOwnedGuard,
  onEnterSelectSideEffects,
}: UseLedgerSelectModeArgs) {
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [sharedBatchWarnOpen, setSharedBatchWarnOpen] = useState(false)
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false)
  const [batchDeleting, setBatchDeleting] = useState(false)

  const selectedRows = useMemo(
    () => rows.filter((item) => selectedIds.has(item.id)),
    [rows, selectedIds],
  )

  const selectHistoryPushed = useRef(false)

  /** 退出多选并清理关联弹窗；处理 Capacitor 返回键与 history 栈残留 */
  function clearSelectUi() {
    setSelectMode(false)
    setSelectedIds(new Set())
    setSharedBatchWarnOpen(false)
    setBatchConfirmOpen(false)
    const wasPushed = selectHistoryPushed.current
    selectHistoryPushed.current = false
    const state = window.history.state as { shilv?: string } | null
    // Capacitor 返回有时不 pop：若仍停在 ledger-select 帧则 replace 掉，避免再按一次才退出 App
    if (wasPushed && state?.shilv === 'ledger-select') {
      window.history.replaceState({ shilv: 'guard' }, '')
    }
  }

  function exitSelectMode() {
    clearSelectUi()
  }

  /**
   * @description 长按进入多选：关掉其它面板，并 push 历史帧让系统返回先退出多选
   */
  function enterSelectMode(space: LedgerRow) {
    onEnterSelectSideEffects()
    setSelectMode(true)
    setSelectedIds(new Set([space.id]))
    if (!selectHistoryPushed.current) {
      selectHistoryPushed.current = true
      window.history.pushState({ shilv: 'ledger-select' }, '')
    }
  }

  function toggleSelect(spaceId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(spaceId)) next.delete(spaceId)
      else next.add(spaceId)
      return next
    })
  }

  function toggleSelectAll() {
    if (rows.length === 0) return
    if (selectedIds.size === rows.length) {
      setSelectedIds(new Set())
      return
    }
    setSelectedIds(new Set(rows.map((item) => item.id)))
  }

  // 多选时把取消回调注册到全局闸门，供 App 拦截返回键/切 Tab
  useEffect(() => {
    if (!selectMode) {
      registerLedgerSelectCancel(null)
      return
    }
    registerLedgerSelectCancel(() => {
      clearSelectUi()
    })
    return () => registerLedgerSelectCancel(null)
  }, [selectMode])

  /**
   * @description 批量删除入口：共享账本拒批删；删光唯一自有账本则开保护弹窗
   */
  function requestBatchDelete() {
    if (selectedRows.length === 0) {
      showToast('请先选择账本')
      return
    }
    if (selectedRows.some(isSharedLedger)) {
      setSharedBatchWarnOpen(true)
      return
    }
    const ownedSelected = selectedRows.filter((item) => item.isOwner).length
    if (myOwnedSpacesCount - ownedSelected < 1) {
      openLastOwnedGuard('danger')
      return
    }
    setBatchConfirmOpen(true)
  }

  async function confirmBatchDelete() {
    if (batchDeleting || selectedRows.length === 0) return
    if (selectedRows.some(isSharedLedger)) {
      setBatchConfirmOpen(false)
      setSharedBatchWarnOpen(true)
      return
    }
    const ownedSelected = selectedRows.filter((item) => item.isOwner).length
    if (myOwnedSpacesCount - ownedSelected < 1) {
      setBatchConfirmOpen(false)
      openLastOwnedGuard('danger')
      return
    }

    const targets = [...selectedRows]
    const count = targets.length
    setBatchDeleting(true)
    try {
      await batchDissolvePrivateSpaces(targets, userId, {
        knownOwnedCount: myOwnedSpacesCount,
      })
      setBatchConfirmOpen(false)
      exitSelectMode()
      await refreshSpaces(currentSpaceId)
      await loadRows({ silent: true })
      showToast(`已成功删除 ${count} 个账本`)
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '删除失败')
      if (raw.includes('共享账本')) {
        setBatchConfirmOpen(false)
        setSharedBatchWarnOpen(true)
      } else if (raw.includes('至少需要保留')) {
        setBatchConfirmOpen(false)
        openLastOwnedGuard('danger')
      } else {
        showToast(raw)
      }
    } finally {
      setBatchDeleting(false)
    }
  }

  return {
    selectMode,
    selectedIds,
    selectedRows,
    sharedBatchWarnOpen,
    setSharedBatchWarnOpen,
    batchConfirmOpen,
    setBatchConfirmOpen,
    batchDeleting,
    exitSelectMode,
    enterSelectMode,
    toggleSelect,
    toggleSelectAll,
    requestBatchDelete,
    confirmBatchDelete,
  }
}
