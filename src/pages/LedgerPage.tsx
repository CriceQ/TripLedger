/**
 * @file 账本列表页（创建/加入/邀请/成员/改名/转让/解散）
 * @description
 * 标题一律读 `space.name`；共享账本展示「共享 · X人」与「（群主：…）」。
 * 多弹窗互斥靠 open 条件组合，避免 ActionSheet 与子流程同时露出。
 * 列表等人数/笔数/群主名齐了再一次性渲染；首屏用骨架占位，下拉刷新保留旧列表防 CLS。
 * 逻辑已拆至 hooks/useLedger* 与 components/ledger/*，本文件只做组装。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import PullToRefresh from 'react-simple-pull-to-refresh'
import { pb } from '@/api/pocketbase'
import { useCurrentSpace } from '@/hooks/useCurrentSpace'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useLedgerCreateJoinRename } from '@/hooks/useLedgerCreateJoinRename'
import { useLedgerDanger } from '@/hooks/useLedgerDanger'
import { useLedgerInvite } from '@/hooks/useLedgerInvite'
import { useLedgerList } from '@/hooks/useLedgerList'
import { useLedgerMembers } from '@/hooks/useLedgerMembers'
import { useLedgerSelectMode } from '@/hooks/useLedgerSelectMode'
import { PullRefreshHint, PullRefreshRefreshing } from '@/components/layout/PullRefreshIndicator'
import {
  HeaderActionGroup,
  HeaderCreateButton,
  InlineSearchField,
  SearchToggle,
} from '@/components/ui/InlineSearch'
import BusyOverlay from '@/components/ui/BusyOverlay'
import DeleteLedgerOverlay from '@/components/ui/DeleteLedgerOverlay'
import EmptyState from '@/components/ui/EmptyState'
import { showToast } from '@/components/ui/Toast'
import LedgerActionMenuModal from '@/components/business/ledger/LedgerActionMenuModal'
import CrossSpaceStatsEntryCard from '@/components/business/ledger/CrossSpaceStatsEntryCard'
import CrossSpaceStatsModal from '@/components/business/ledger/CrossSpaceStatsModal'
import LedgerCard from '@/components/business/ledger/LedgerCard'
import LedgerCreateModal from '@/components/business/ledger/LedgerCreateModal'
import LedgerInviteModal from '@/components/business/ledger/LedgerInviteModal'
import LedgerJoinModal from '@/components/business/ledger/LedgerJoinModal'
import LedgerMembersModal from '@/components/business/ledger/LedgerMembersModal'
import LedgerOwnerGateModal from '@/components/business/ledger/LedgerOwnerGateModal'
import LedgerRenameModal from '@/components/business/ledger/LedgerRenameModal'
import type { LedgerRow } from '@/components/business/ledger/types'
import {
  dangerBody,
  dangerLabel,
  dangerTitle,
  labelOf,
} from '@/components/business/ledger/types'
import ConfirmModal from '@/components/ui/ConfirmModal'

/** 首屏加载骨架：固定高度，避免半成品标签逐个出现挤布局 */
function LedgerListSkeleton() {
  return (
    <ul className="space-y-2.5" aria-hidden="true">
      {[0, 1, 2].map((key) => (
        <li
          key={key}
          className="rounded-2xl border border-hairline/50 bg-white px-4 py-3.5"
        >
          <div className="flex items-center gap-2">
            <div className="h-4 min-w-0 flex-1 animate-pulse rounded bg-[#ecece8]" />
            <div className="h-4 w-16 shrink-0 animate-pulse rounded-full bg-[#ecece8]" />
          </div>
          <div className="mt-2 h-3 w-20 animate-pulse rounded bg-[#f0f0ee]" />
        </li>
      ))}
    </ul>
  )
}

/**
 * @description 账本 Tab 主页面：列表、邀请、成员管理、改名、转让、解散与批量删除
 */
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
      <header
        className="z-40 w-full shrink-0 space-y-1 bg-canvas px-6 pb-2"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
      >
        {select.selectMode ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <h1 className="font-sans text-xl font-extralight tracking-wide text-ink">
                已选择 {select.selectedIds.size} 项
              </h1>
              <button
                type="button"
                className="shrink-0 text-sm font-light text-ink-soft transition-opacity active:opacity-60"
                onClick={select.toggleSelectAll}
              >
                {select.selectedIds.size === rows.length && rows.length > 0
                  ? '取消全选'
                  : '全选'}
              </button>
            </div>
            <button
              type="button"
              className="shrink-0 px-1 text-sm font-light text-mute-warm transition-opacity active:opacity-60"
              onClick={select.exitSelectMode}
            >
              取消
            </button>
          </div>
        ) : searchOpen ? (
          <InlineSearchField
            query={searchQuery}
            placeholder="搜索账本或群主"
            onChange={setSearchQuery}
            onCancel={closeSearch}
          />
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <h1 className="min-w-0 font-sans text-2xl font-extralight tracking-wide text-ink">
                我的账本
              </h1>
              <HeaderActionGroup>
                <SearchToggle onClick={() => setSearchOpen(true)} />
                <HeaderCreateButton
                  label="新建账本"
                  aria-label="新建或加入账本"
                  onClick={() => setAddMenuOpen(true)}
                />
              </HeaderActionGroup>
            </div>
            <p className="truncate text-xs font-light text-mute-soft">
              {rows.length > 0
                ? `共 ${
                    filterQuery.trim() ? filteredRows.length : rows.length
                  } 本 · 切换与共享`
                : '新建或加入账本'}
            </p>
          </>
        )}
      </header>

      <PullToRefresh
        onRefresh={handlePullRefresh}
        isPullable={!select.selectMode && !select.batchDeleting}
        pullingContent={<PullRefreshHint />}
        refreshingContent={<PullRefreshRefreshing />}
        pullDownThreshold={68}
        maxPullDownDistance={96}
        resistance={1.4}
        backgroundColor="transparent"
        className="ledger-ptr min-h-0 flex-1"
      >
        <div className={`space-y-5 px-6 pb-2 ${select.selectMode ? 'pb-28' : ''}`}>
          {hasNoOwnedSpace ? (
            <p className="rounded-xl border border-[#e8d9a8]/70 bg-[#f7f1da]/70 px-3 py-2 text-[11px] font-light leading-relaxed text-[#8a7a4a]">
              你目前没有自己创建的账本。建议点右上角「+」新建一个私人账本，退出他人账本时也会自动为你保留一个默认账本。
            </p>
          ) : null}

          {!select.selectMode && rows.length > 0 ? (
            <CrossSpaceStatsEntryCard
              onClick={() => {
                setActionMenuOpen(false)
                setStatsOpen(true)
              }}
            />
          ) : null}

          {loading && rows.length === 0 ? (
            <div key="ledger-loading" className="soft-enter">
              <LedgerListSkeleton />
            </div>
          ) : !loading && rows.length === 0 ? (
            <div key="ledger-empty" className="soft-enter">
              <EmptyState
                illustration="inbox"
                title="还没有账本"
                hint="点右上角「+」新建一个，旅途就从这里开始"
              />
            </div>
          ) : filterQuery.trim() && filteredRows.length === 0 ? (
            <div key="ledger-search-empty" className="soft-enter">
              <EmptyState
                illustration="leaf"
                title="没有找到相关账本"
                hint="换个关键词试试"
              />
            </div>
          ) : (
            <div key="ledger-list" className="soft-enter">
              <ul className="space-y-3">
                {(select.selectMode ? rows : filteredRows).map((space) => (
                  <li key={space.id}>
                    <LedgerCard
                      space={space}
                      selfUserId={userId}
                      isCurrent={space.id === currentSpaceId}
                      selectMode={select.selectMode}
                      checked={select.selectedIds.has(space.id)}
                      onActivate={() => handleActivate(space)}
                      onMore={() => {
                        members.setMemberActionTarget(null)
                        setActionSpace(space)
                        setActionMenuOpen(true)
                      }}
                      onEnterSelect={() => select.enterSelectMode(space)}
                      onToggleSelect={() => select.toggleSelect(space.id)}
                    />
                  </li>
                ))}
              </ul>
              <p className="pt-4 text-center text-[11px] font-light text-mute">
                没有更多账本了
              </p>
            </div>
          )}
        </div>
      </PullToRefresh>

      {select.selectMode ? (
        <div
          className="pointer-events-none fixed inset-x-0 z-40 px-4 pb-3"
          style={{ bottom: 'var(--bottom-nav-offset)' }}
        >
          <div className="pointer-events-auto mx-auto max-w-lg rounded-2xl bg-paper/95 px-1 py-1">
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-center rounded-xl border border-[#d4a0a0]/40 bg-[#d4a0a0]/20 text-sm font-light text-[#d4a0a0] transition-opacity active:opacity-70 disabled:opacity-50"
              disabled={select.batchDeleting || select.selectedIds.size === 0}
              onClick={select.requestBatchDelete}
            >
              {select.batchDeleting ? '删除中…' : '删除所选'}
            </button>
          </div>
        </div>
      ) : null}

      <CrossSpaceStatsModal
        open={statsOpen && !select.selectMode}
        spaces={rows}
        userId={userId}
        onClose={() => setStatsOpen(false)}
      />
      <ConfirmModal
        open={select.sharedBatchWarnOpen}
        title="无法批量删除"
        description="所选账本中包含共享账本。为保证数据安全，请单独进入账本进行解散或退出操作。"
        showFooter={false}
        onClose={() => select.setSharedBatchWarnOpen(false)}
      >
        <div className="px-5 pb-5">
          <button
            type="button"
            className="min-h-10 w-full text-sm font-light text-mute-soft"
            onClick={() => select.setSharedBatchWarnOpen(false)}
          >
            知道了
          </button>
        </div>
      </ConfirmModal>
      <ConfirmModal
        open={select.batchConfirmOpen}
        title="确认删除"
        description={`确认彻底删除这 ${select.selectedRows.length} 个账本及所有账单数据吗？`}
        confirmText={select.batchDeleting ? '删除中…' : '彻底删除'}
        confirmDisabled={select.batchDeleting || select.selectedRows.length === 0}
        onClose={() => {
          if (select.batchDeleting) return
          select.setBatchConfirmOpen(false)
        }}
        onConfirm={() => {
          void select.confirmBatchDelete()
        }}
      />
      <ConfirmModal
        open={addMenuOpen && !select.selectMode}
        title="账本"
        showFooter={false}
        onClose={() => setAddMenuOpen(false)}
      >
        <div className="px-2 pb-2 pt-1">
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-ink transition-colors active:bg-paper"
            onClick={() => {
              setAddMenuOpen(false)
              form.setCreateName('')
              form.setCreateSpaceType('travel')
              form.setCreateOpen(true)
            }}
          >
            新建账本
          </button>
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-ink transition-colors active:bg-paper"
            onClick={() => {
              setAddMenuOpen(false)
              form.setJoinCode('')
              form.setJoinOpen(true)
            }}
          >
            通过邀请码加入
          </button>
        </div>
      </ConfirmModal>
      <LedgerActionMenuModal
        open={
          actionMenuOpen &&
          Boolean(actionSpace) &&
          !form.renameOpen &&
          !invite.inviteOpen &&
          !members.membersOpen &&
          !danger.dangerOpen &&
          !danger.ownerGateOpen &&
          !danger.dissolveConfirmOpen &&
          !danger.lastOwnedGuardOpen &&
          !members.memberActionTarget &&
          !members.transferTarget &&
          !members.removeTarget
        }
        busy={busy}
        selfUserId={userId}
        actionSpace={actionSpace}
        onClose={() => {
          setActionMenuOpen(false)
          setActionSpace(null)
        }}
        onOpenMembers={() => {
          if (!actionSpace) return
          void members.openMembers(actionSpace)
        }}
        onOpenInvite={() => {
          if (!actionSpace) return
          setActionMenuOpen(false)
          void invite.openInvite(actionSpace)
        }}
        onOpenRename={() => {
          if (!actionSpace) return
          form.openRename(actionSpace)
        }}
        onOpenDanger={() => {
          if (!actionSpace) return
          setActionMenuOpen(false)
          danger.openDangerOrGate(actionSpace)
        }}
      />
      <LedgerRenameModal
        open={form.renameOpen && Boolean(actionSpace)}
        busy={busy}
        name={form.renameName}
        inputRef={form.renameInputRef}
        onNameChange={form.setRenameName}
        onClose={() => form.setRenameOpen(false)}
        onConfirm={() => {
          void form.handleRename()
        }}
      />
      <LedgerCreateModal
        open={form.createOpen}
        busy={busy}
        name={form.createName}
        spaceType={form.createSpaceType}
        onNameChange={form.setCreateName}
        onSpaceTypeChange={form.setCreateSpaceType}
        onClose={() => {
          form.setCreateOpen(false)
          form.setCreateSpaceType('travel')
        }}
        onConfirm={() => {
          void form.handleCreate()
        }}
      />
      <LedgerJoinModal
        open={form.joinOpen}
        busy={busy}
        code={form.joinCode}
        onCodeChange={form.setJoinCode}
        onClose={() => form.setJoinOpen(false)}
        onConfirm={() => {
          void form.handleJoin()
        }}
        onScannedCode={(code) => {
          void form.handleJoin(code)
        }}
      />
      <LedgerMembersModal
        open={
          members.membersOpen &&
          !invite.inviteOpen &&
          !members.memberActionTarget &&
          !members.transferTarget &&
          !members.removeTarget &&
          !danger.lastOwnedGuardOpen
        }
        busy={busy}
        userId={userId}
        actionSpace={actionSpace}
        members={members.members}
        membersLoading={members.membersLoading}
        onClose={() => {
          members.closeMembers()
          setActionSpace(null)
        }}
        onSelectMember={(member) => members.setMemberActionTarget(member)}
        onInvite={() => {
          if (!actionSpace) return
          const space = actionSpace
          members.closeMembers()
          void invite.openInvite(space)
        }}
      />
      <ConfirmModal
        open={Boolean(members.memberActionTarget)}
        title={members.memberActionTarget?.name ?? '成员'}
        showFooter={false}
        onClose={() => {
          if (busy) return
          members.setMemberActionTarget(null)
        }}
      >
        <div className="px-2 pb-2 pt-1">
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-ink transition-colors active:bg-paper"
            disabled={busy}
            onClick={() => {
              if (!members.memberActionTarget) return
              members.requestTransfer(members.memberActionTarget)
            }}
          >
            设为群主
          </button>
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#d4a0a0] transition-colors active:bg-paper"
            disabled={busy}
            onClick={() => {
              if (!members.memberActionTarget) return
              members.requestRemove(members.memberActionTarget)
            }}
          >
            移出账本
          </button>
        </div>
      </ConfirmModal>
      <LedgerInviteModal
        open={invite.inviteOpen}
        inviteLoading={invite.inviteLoading}
        inviteExpired={invite.inviteExpired}
        inviteCode={invite.inviteCode}
        inviteTimeLeft={invite.inviteTimeLeft}
        canRefresh={Boolean(actionSpace)}
        onClose={invite.closeInvite}
        onRefresh={() => {
          if (!actionSpace) return
          void invite.refreshInvite(actionSpace)
        }}
        onCopy={() => {
          void invite.copyInvite()
        }}
      />
      <ConfirmModal
        open={danger.dangerOpen}
        title={
          actionSpace ? dangerTitle(actionSpace, userId) : '确认'
        }
        description={actionSpace ? dangerBody(actionSpace) : ''}
        confirmText={actionSpace ? dangerLabel(actionSpace) : '确定'}
        confirmDisabled={busy || !actionSpace}
        onClose={() => {
          if (busy) return
          danger.setDangerOpen(false)
        }}
        onConfirm={() => {
          void danger.confirmDanger()
        }}
      />
      <LedgerOwnerGateModal
        open={danger.ownerGateOpen && Boolean(actionSpace)}
        busy={busy}
        canAct={Boolean(actionSpace)}
        onClose={() => danger.setOwnerGateOpen(false)}
        onTransfer={() => {
          danger.setOwnerGateOpen(false)
          if (actionSpace && danger.blockLastOwned('transfer', actionSpace)) return
          if (actionSpace) void members.openMembers(actionSpace)
        }}
        onDissolve={() => {
          danger.setOwnerGateOpen(false)
          if (actionSpace && danger.blockLastOwned('danger', actionSpace)) return
          danger.setDissolveConfirmOpen(true)
        }}
      />
      <ConfirmModal
        open={danger.dissolveConfirmOpen}
        title={
          actionSpace
            ? `确认解散「${labelOf(actionSpace, userId)}」吗？`
            : '确认解散'
        }
        description={
          actionSpace
            ? `该账本已分享给 ${actionSpace.memberCount} 人，解散将清空所有人的数据，是否继续？`
            : ''
        }
        confirmText="解散账本"
        confirmDisabled={busy || !actionSpace}
        onClose={() => {
          if (busy) return
          danger.setDissolveConfirmOpen(false)
        }}
        onConfirm={() => {
          void danger.confirmDissolveShared()
        }}
      />
      <ConfirmModal
        open={danger.lastOwnedGuardOpen}
        title={
          danger.lastOwnedGuardKind === 'transfer' ? '无法转让' : '无法删除/解散'
        }
        description={
          danger.lastOwnedGuardKind === 'transfer'
            ? '你至少需要保留一个由自己创建的账本，无法转让唯一账本。请先新建一个账本。'
            : '你至少需要保留一个由自己创建的账本。请先新建一个账本，再对本账本进行操作。'
        }
        showFooter={false}
        onClose={() => danger.setLastOwnedGuardOpen(false)}
      >
        <div className="space-y-4 px-5 pb-5">
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-center rounded-xl border border-ink/20 text-sm font-light text-ink transition-opacity active:opacity-70"
            onClick={() => {
              danger.setLastOwnedGuardOpen(false)
              setActionSpace(null)
              form.setCreateName('')
              form.setCreateSpaceType('travel')
              form.setCreateOpen(true)
            }}
          >
            去新建账本
          </button>
          <button
            type="button"
            className="min-h-10 w-full text-sm font-light text-mute-soft"
            onClick={() => danger.setLastOwnedGuardOpen(false)}
          >
            知道了
          </button>
        </div>
      </ConfirmModal>
      <ConfirmModal
        open={Boolean(members.transferTarget)}
        title={
          members.transferTarget
            ? `确认将群主转让给 ${members.transferTarget.name} 吗？`
            : '转让群主'
        }
        description="转让后你将变为普通成员，对方将获得解散与邀请管理权限。"
        confirmText="确认转让"
        confirmDisabled={busy || !members.transferTarget}
        onClose={() => {
          if (busy) return
          members.setTransferTarget(null)
        }}
        onConfirm={() => {
          void members.confirmTransfer()
        }}
      />
      <ConfirmModal
        open={Boolean(members.removeTarget)}
        title={
          members.removeTarget
            ? `确认移出 ${members.removeTarget.name} 吗？`
            : '移出成员'
        }
        description="移出后对方将无法再查看该账本的账单。"
        confirmText="移出"
        confirmDisabled={busy || !members.removeTarget}
        onClose={() => {
          if (busy) return
          members.setRemoveTarget(null)
        }}
        onConfirm={() => {
          void members.confirmRemove()
        }}
      />
      {/* 删除/解散账本：模拟环形进度（已知总数 + 前端跳动） */}
      <DeleteLedgerOverlay
        open={danger.deleteProgressOpen}
        progress={danger.deleteProgress}
        total={danger.deleteTotal}
      />
      {/* 退出账本 / 批量删除：简易忙碌锁 */}
      <BusyOverlay
        open={danger.isDeleting || select.batchDeleting}
        message="正在清理数据，请稍候..."
      />
    </div>
  )
}
