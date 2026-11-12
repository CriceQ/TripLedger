/**
 * @file 账本列表页（创建/加入/邀请/成员/改名/转让/解散）
 * @description
 * 纯组装壳：hooks 编排状态，Header / ListView / Modals 负责渲染。
 * 多弹窗互斥与业务流转保持与拆分前一致。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { pb } from '@/api/pocketbase'
import LedgerHeader from '@/components/business/ledger/LedgerHeader'
import LedgerListView from '@/components/business/ledger/LedgerListView'
import LedgerPageModals from '@/components/business/ledger/LedgerPageModals'
import type { LedgerRow } from '@/components/business/ledger/types'
import { labelOf } from '@/components/business/ledger/types'
import { showToast } from '@/components/ui/Toast'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { useCurrentSpace } from '@/hooks/useCurrentSpace'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useLedgerCreateJoinRename } from '@/hooks/useLedgerCreateJoinRename'
import { useLedgerDanger } from '@/hooks/useLedgerDanger'
import { useLedgerInvite } from '@/hooks/useLedgerInvite'
import { useLedgerList } from '@/hooks/useLedgerList'
import { useLedgerMembers } from '@/hooks/useLedgerMembers'
import { useLedgerSelectMode } from '@/hooks/useLedgerSelectMode'

/** @description 账本 Tab 主页面：组装 hooks 与子视图 */
export default function LedgerPage() {
  const {
    currentSpaceId,
    switchSpace,
    onSpaceJoined,
    onLeaveSpace,
    onDissolveSpace,
    refreshSpaces,
  } = useCurrentSpace()

  const userId = String(pb.authStore.record?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [actionSpace, setActionSpace] = useState<LedgerRow | null>(null)
  /** 仅用户点「…」才为 true，避免 openMembers 等流程误闪操作面板 */
  const [actionMenuOpen, setActionMenuOpen] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const debouncedSearch = useDebouncedValue(searchQuery, 300)
  const filterQuery = searchQuery.trim() === '' ? '' : debouncedSearch

  function closeSearch() {
    setSearchOpen(false)
    setSearchQuery('')
  }

  /** 搜索展开时接管物理返回键：先收起搜索，不退出账本页 */
  useEffect(() => {
    if (!searchOpen) return
    return registerModalDismiss(closeSearch)
  }, [searchOpen])

  const { rows, loading, loadRows, handlePullRefresh } = useLedgerList({
    userId,
    currentSpaceId,
    refreshSpaces,
  })

  const filteredRows = useMemo(() => {
    const q = filterQuery.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((space) => {
      const name = String(space.name ?? '').toLowerCase()
      const display = labelOf(space, userId).toLowerCase()
      const owner = String(space.ownerName ?? '').toLowerCase()
      return name.includes(q) || display.includes(q) || owner.includes(q)
    })
  }, [rows, filterQuery, userId])

  const myOwnedSpacesCount = rows.filter(
    (item) => item.isOwner || (item.ownerId && item.ownerId === userId),
  ).length
  const hasNoOwnedSpace = !loading && rows.length > 0 && myOwnedSpacesCount === 0

  const blockLastOwnedRef = useRef<
    (kind?: 'danger' | 'transfer', space?: LedgerRow | null) => boolean
  >(() => false)

  const members = useLedgerMembers({
    userId,
    busy,
    setBusy,
    actionSpace,
    setActionSpace,
    loadRows,
    blockLastOwned: (kind = 'danger', space = actionSpace) =>
      blockLastOwnedRef.current(kind, space),
    onBeforeOpen: () => {
      setActionMenuOpen(false)
    },
  })

  const danger = useLedgerDanger({
    busy,
    setBusy,
    actionSpace,
    setActionSpace,
    myOwnedSpacesCount,
    loadRows,
    onLeaveSpace,
    onDissolveSpace,
    clearMemberTargets: () => {
      members.setMemberActionTarget(null)
      members.setTransferTarget(null)
      members.setRemoveTarget(null)
    },
    closeMembersPanel: () => members.setMembersOpen(false),
  })
  blockLastOwnedRef.current = danger.blockLastOwned

  const invite = useLedgerInvite({
    setActionSpace,
    onBeforeOpen: () => {
      setActionMenuOpen(false)
      members.setMembersOpen(false)
      members.setMemberActionTarget(null)
      members.setTransferTarget(null)
      members.setRemoveTarget(null)
    },
  })

  const form = useLedgerCreateJoinRename({
    userId,
    busy,
    setBusy,
    actionSpace,
    setActionSpace,
    setActionMenuOpen,
    loadRows,
    onSpaceJoined,
    refreshSpaces,
  })

  const select = useLedgerSelectMode({
    rows,
    userId,
    currentSpaceId,
    myOwnedSpacesCount,
    refreshSpaces,
    loadRows,
    openLastOwnedGuard: (kind) => danger.openLastOwnedGuardRef.current(kind),
    onEnterSelectSideEffects: () => {
      setActionMenuOpen(false)
      setAddMenuOpen(false)
      setStatsOpen(false)
      closeSearch()
      members.setMembersOpen(false)
      invite.setInviteOpen(false)
    },
  })

  useEffect(() => {
    if (select.selectMode) closeSearch()
  }, [select.selectMode])

  function handleActivate(space: LedgerRow) {
    if (space.id === currentSpaceId) {
      showToast('当前正在使用该账本')
      return
    }
    switchSpace(space.id)
    showToast(`已切换至「${labelOf(space, userId)}」`)
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <LedgerHeader
        selectMode={select.selectMode}
        selectedCount={select.selectedIds.size}
        totalCount={rows.length}
        searchOpen={searchOpen}
        searchQuery={searchQuery}
        rowCount={rows.length}
        filteredCount={filteredRows.length}
        filterActive={Boolean(filterQuery.trim())}
        onToggleSelectAll={select.toggleSelectAll}
        onExitSelectMode={select.exitSelectMode}
        onSearchChange={setSearchQuery}
        onSearchCancel={closeSearch}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAddMenu={() => setAddMenuOpen(true)}
      />

      <LedgerListView
        rows={rows}
        filteredRows={filteredRows}
        loading={loading}
        userId={userId}
        currentSpaceId={currentSpaceId}
        hasNoOwnedSpace={hasNoOwnedSpace}
        selectMode={select.selectMode}
        selectedIds={select.selectedIds}
        batchDeleting={select.batchDeleting}
        filterQuery={filterQuery}
        onPullRefresh={handlePullRefresh}
        onOpenStats={() => {
          setActionMenuOpen(false)
          setStatsOpen(true)
        }}
        onActivate={handleActivate}
        onMore={(space) => {
          members.setMemberActionTarget(null)
          setActionSpace(space)
          setActionMenuOpen(true)
        }}
        onEnterSelect={(space) => select.enterSelectMode(space)}
        onToggleSelect={(id) => select.toggleSelect(id)}
        onRequestBatchDelete={select.requestBatchDelete}
      />

      <LedgerPageModals
        userId={userId}
        busy={busy}
        rows={rows}
        actionSpace={actionSpace}
        setActionSpace={setActionSpace}
        actionMenuOpen={actionMenuOpen}
        setActionMenuOpen={setActionMenuOpen}
        addMenuOpen={addMenuOpen}
        setAddMenuOpen={setAddMenuOpen}
        statsOpen={statsOpen}
        setStatsOpen={setStatsOpen}
        select={select}
        form={form}
        members={members}
        invite={invite}
        danger={danger}
      />
    </div>
  )
}
