/**
 * @file 退出 / 解散 / 唯一自有保护 / 群主门闸
 */
import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { SpaceInfo } from '@/api/spaces'
import type { LedgerRow } from '@/components/business/ledger/types'
import { showToast } from '@/components/ui/Toast'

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

  async function confirmDanger() {
    if (!actionSpace || busy) return
    const space = actionSpace
    if (space.isOwner && space.memberCount > 1) {
      setDangerOpen(false)
      showToast('你是群主，无法直接退出。请先转让群主或解散账本。')
      setOwnerGateOpen(true)
      return
    }
    if (space.isOwner && blockLastOwned('danger', space)) return

    setBusy(true)
    try {
      if (space.isOwner) {
        await onDissolveSpace(space)
        setDangerOpen(false)
        setOwnerGateOpen(false)
        setActionSpace(null)
        await loadRows()
        showToast('账本已删除')
      } else {
        await onLeaveSpace(space)
        setDangerOpen(false)
        setActionSpace(null)
        await loadRows()
        showToast('已退出账本')
      }
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '操作失败')
      showToast(
        raw.startsWith('退出失败') || raw.startsWith('解散失败') || raw.startsWith('转让失败')
          ? raw
          : `操作失败：${raw}`,
      )
    } finally {
      setBusy(false)
    }
  }

  async function confirmDissolveShared() {
    if (!actionSpace || busy) return
    if (blockLastOwned('danger', actionSpace)) return
    const space = actionSpace
    setBusy(true)
    try {
      await onDissolveSpace(space)
      setDangerOpen(false)
      setOwnerGateOpen(false)
      setDissolveConfirmOpen(false)
      closeMembersPanel()
      setActionSpace(null)
      await loadRows()
      showToast('账本已解散')
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '操作失败')
      showToast(raw.startsWith('解散失败') ? raw : `操作失败：${raw}`)
    } finally {
      setBusy(false)
    }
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
    openLastOwnedGuard,
    openLastOwnedGuardRef,
    blockLastOwned,
    openDangerOrGate,
    confirmDanger,
    confirmDissolveShared,
  }
}
