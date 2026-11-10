/**
 * @file 账本成员列表、转让群主、移出成员
 */
import { useState, type Dispatch, type SetStateAction } from 'react'
import {
  listSpaceMembers,
  removeSpaceMember,
  transferSpaceOwnership,
  type SpaceMemberInfo,
} from '@/api/spaces'
import type { LedgerRow } from '@/components/business/ledger/types'
import { showToast } from '@/components/ui/Toast'

type UseLedgerMembersArgs = {
  userId: string
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
  actionSpace: LedgerRow | null
  setActionSpace: Dispatch<SetStateAction<LedgerRow | null>>
  loadRows: (opts?: { silent?: boolean }) => Promise<void>
  blockLastOwned: (
    kind?: 'danger' | 'transfer',
    space?: LedgerRow | null,
  ) => boolean
  onBeforeOpen: () => void
}

/**
 * @description 成员面板与转让/移出确认流程
 */
export function useLedgerMembers({
  userId,
  busy,
  setBusy,
  actionSpace,
  setActionSpace,
  loadRows,
  blockLastOwned,
  onBeforeOpen,
}: UseLedgerMembersArgs) {
  const [membersOpen, setMembersOpen] = useState(false)
  const [members, setMembers] = useState<SpaceMemberInfo[]>([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [memberActionTarget, setMemberActionTarget] = useState<SpaceMemberInfo | null>(
    null,
  )
  const [transferTarget, setTransferTarget] = useState<SpaceMemberInfo | null>(null)
  const [removeTarget, setRemoveTarget] = useState<SpaceMemberInfo | null>(null)

  /** 打开成员列表；失败则关窗，避免空列表误操作转让/移出 */
  async function openMembers(space: LedgerRow) {
    onBeforeOpen()
    setActionSpace(space)
    setMemberActionTarget(null)
    setMembers([])
    setMembersOpen(true)
    setMembersLoading(true)
    try {
      const list = await listSpaceMembers(space.id, space.ownerId)
      setMembers(list)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '加载成员失败')
      setMembersOpen(false)
    } finally {
      setMembersLoading(false)
    }
  }

  function closeMembers() {
    setMembersOpen(false)
    setMemberActionTarget(null)
    setTransferTarget(null)
    setRemoveTarget(null)
  }

  /** 发起转让：先过「唯一自有」闸，再打开确认弹窗 */
  function requestTransfer(member: SpaceMemberInfo) {
    if (!actionSpace) return
    if (blockLastOwned('transfer', actionSpace)) return
    setMemberActionTarget(null)
    setTransferTarget(member)
  }

  function requestRemove(member: SpaceMemberInfo) {
    setMemberActionTarget(null)
    setRemoveTarget(member)
  }

  async function confirmTransfer() {
    if (!actionSpace || !transferTarget || busy || !userId) return
    const space = actionSpace
    if (blockLastOwned('transfer', space)) return
    const target = transferTarget
    setBusy(true)
    try {
      await transferSpaceOwnership(space.id, userId, target.userId)
      setTransferTarget(null)
      const updated: LedgerRow = {
        ...space,
        ownerId: target.userId,
        isOwner: false,
      }
      setActionSpace(updated)
      const list = await listSpaceMembers(space.id, target.userId)
      setMembers(list)
      await loadRows({ silent: true })
      showToast('转让成功')
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '转让失败')
      showToast(
        raw.includes('无法转让唯一账本') || raw.startsWith('转让失败')
          ? raw
          : `转让失败：${raw}`,
      )
    } finally {
      setBusy(false)
    }
  }

  async function confirmRemove() {
    if (!actionSpace || !removeTarget || busy || !userId) return
    const space = actionSpace
    const target = removeTarget
    setBusy(true)
    try {
      await removeSpaceMember(space.id, userId, target.userId)
      setRemoveTarget(null)
      const list = await listSpaceMembers(space.id, space.ownerId)
      setMembers(list)
      setActionSpace({
        ...space,
        memberCount: Math.max(list.length, 1),
      })
      await loadRows({ silent: true })
      showToast('已移出')
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '移出失败')
      showToast(raw.startsWith('移出失败') ? raw : `移出失败：${raw}`)
    } finally {
      setBusy(false)
    }
  }

  return {
    membersOpen,
    members,
    membersLoading,
    memberActionTarget,
    setMemberActionTarget,
    transferTarget,
    setTransferTarget,
    removeTarget,
    setRemoveTarget,
    openMembers,
    closeMembers,
    requestTransfer,
    requestRemove,
    confirmTransfer,
    confirmRemove,
    setMembersOpen,
  }
}
