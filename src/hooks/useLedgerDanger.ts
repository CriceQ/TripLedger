/**
 * @file 退出 / 解散 / 唯一自有保护 / 群主门闸
 * @description 删除/解散账本走模拟环形进度遮罩；退出仍用 BusyOverlay。
 */
import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { countSpaceExpenses, type SpaceInfo } from '@/api/spaces'
import type { LedgerRow } from '@/components/business/ledger/types'
import { showToast } from '@/components/ui/Toast'
import {
  deleteCeremonyMinMs,
  startSimulatedDeleteProgress,
  waitMs,
} from '@/utils/simulatedDeleteProgress'

type Args = {
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
  actionSpace: LedgerRow | null
  setActionSpace: Dispatch<SetStateAction<LedgerRow | null>>
  myOwnedSpacesCount: number
  loadRows: (opts?: { silent?: boolean }) => Promise<void>
  onLeaveSpace: (space: SpaceInfo) => void | Promise<void>
  onDissolveSpace: (space: SpaceInfo) => void | Promise<void>
  clearMemberTargets: () => void
  closeMembersPanel: () => void
}

export function useLedgerDanger({
  busy,
  setBusy,
  actionSpace,
  setActionSpace,
  myOwnedSpacesCount,
  loadRows,
  onLeaveSpace,
  onDissolveSpace,
  clearMemberTargets,
  closeMembersPanel,
}: Args) {
  const [dangerOpen, setDangerOpen] = useState(false)
  const [ownerGateOpen, setOwnerGateOpen] = useState(false)
  const [dissolveConfirmOpen, setDissolveConfirmOpen] = useState(false)
  const [lastOwnedGuardOpen, setLastOwnedGuardOpen] = useState(false)
  const [lastOwnedGuardKind, setLastOwnedGuardKind] = useState<'danger' | 'transfer'>(
    'danger',
  )
  /** 退出账本等：简易 BusyOverlay */
  const [isDeleting, setIsDeleting] = useState(false)
  /** 删除/解散账本：模拟进度遮罩 */
  const [deleteProgressOpen, setDeleteProgressOpen] = useState(false)
  const [deleteProgress, setDeleteProgress] = useState(0)
  const [deleteTotal, setDeleteTotal] = useState(0)
  const progressStopRef = useRef<(() => void) | null>(null)

  function clearProgressTimer() {
    progressStopRef.current?.()
    progressStopRef.current = null
  }

  function isLastOwnedSpace(space: LedgerRow): boolean {
    if (!space.isOwner) return false
    return myOwnedSpacesCount <= 1
  }

  function openLastOwnedGuard(kind: 'danger' | 'transfer') {
    setLastOwnedGuardKind(kind)
    setDangerOpen(false)
    setDissolveConfirmOpen(false)
    setOwnerGateOpen(false)
    clearMemberTargets()
    setLastOwnedGuardOpen(true)
  }

  const openLastOwnedGuardRef = useRef(openLastOwnedGuard)
  openLastOwnedGuardRef.current = openLastOwnedGuard

  function blockLastOwned(
    kind: 'danger' | 'transfer' = 'danger',
    space: LedgerRow | null = actionSpace,
  ): boolean {
    if (!space || !isLastOwnedSpace(space)) return false
    openLastOwnedGuardRef.current(kind)
    return true
  }

  function openDangerOrGate(space: LedgerRow) {
    if (space.isOwner && isLastOwnedSpace(space)) {
      openLastOwnedGuard('danger')
      return
    }
    if (space.isOwner && space.memberCount > 1) {
      showToast('你是群主，无法直接退出。请先转让群主或解散账本。')
      setOwnerGateOpen(true)
      return
    }
    setDangerOpen(true)
  }

  /**
   * @description 确认删除/解散：先取账单总数，再模拟进度 + 调级联删除。
   */
  async function dissolveWithProgress(space: LedgerRow) {
    setBusy(true)
    // 确认前再拉一次准确总数（卡片上的 expenseCount 可能略旧）
    let totalCount = Math.max(0, space.expenseCount)
    try {
      totalCount = await countSpaceExpenses(space.id)
    } catch {
      /* 沿用卡片计数 */
    }
    // 空账本也给一点仪式感，避免 0/0
    const total = Math.max(1, totalCount || space.expenseCount || 1)

    setDeleteTotal(total)
    setDeleteProgress(0)
    setDeleteProgressOpen(true)
    clearProgressTimer()
    progressStopRef.current = startSimulatedDeleteProgress({
      total,
      onTick: setDeleteProgress,
    })

    try {
      // 级联删除往往瞬间返回：与最短仪式并行，避免数字几乎没跳就满环
      await Promise.all([
        onDissolveSpace(space),
        waitMs(deleteCeremonyMinMs(total)),
      ])
      // 双边完成 → 清定时器、瞬间拉满、满环停留再关
      clearProgressTimer()
      setDeleteProgress(total)
      await waitMs(300)

      setDangerOpen(false)
      setOwnerGateOpen(false)
      setDissolveConfirmOpen(false)
      closeMembersPanel()
      setActionSpace(null)
      setDeleteProgressOpen(false)
      setDeleteProgress(0)
      setDeleteTotal(0)
      await loadRows({ silent: true })
      showToast('账本已删除')
    } catch (error) {
      clearProgressTimer()
      setDeleteProgressOpen(false)
      setDeleteProgress(0)
      setDeleteTotal(0)
      const raw = error instanceof Error ? error.message : String(error ?? '操作失败')
      showToast(
        raw.startsWith('解散失败') || raw.startsWith('删除失败')
          ? raw
          : '删除失败，请重试',
      )
    } finally {
      setBusy(false)
    }
  }

  async function confirmDanger() {
    if (!actionSpace || busy || isDeleting || deleteProgressOpen) return
    const space = actionSpace
    if (space.isOwner && space.memberCount > 1) {
      setDangerOpen(false)
      showToast('你是群主，无法直接退出。请先转让群主或解散账本。')
      setOwnerGateOpen(true)
      return
    }
    if (space.isOwner && blockLastOwned('danger', space)) return

    if (space.isOwner) {
      await dissolveWithProgress(space)
      return
    }

    // 成员退出：无级联删账单，沿用简易忙碌遮罩
    setBusy(true)
    setIsDeleting(true)
    try {
      await onLeaveSpace(space)
      setDangerOpen(false)
      setActionSpace(null)
      await loadRows({ silent: true })
      showToast('已退出账本')
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '操作失败')
      showToast(
        raw.startsWith('退出失败') ? raw : `删除失败，请重试：${raw}`,
      )
    } finally {
      setIsDeleting(false)
      setBusy(false)
    }
  }

  async function confirmDissolveShared() {
    if (!actionSpace || busy || isDeleting || deleteProgressOpen) return
    if (blockLastOwned('danger', actionSpace)) return
    await dissolveWithProgress(actionSpace)
  }

  return {
    dangerOpen,
    setDangerOpen,
    ownerGateOpen,
    setOwnerGateOpen,
    dissolveConfirmOpen,
    setDissolveConfirmOpen,
    lastOwnedGuardOpen,
    setLastOwnedGuardOpen,
    lastOwnedGuardKind,
    isDeleting,
    deleteProgressOpen,
    deleteProgress,
    deleteTotal,
    openLastOwnedGuard,
    openLastOwnedGuardRef,
    blockLastOwned,
    openDangerOrGate,
    confirmDanger,
    confirmDissolveShared,
  }
}
