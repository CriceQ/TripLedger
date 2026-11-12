// size-exempt: 账本页全部弹窗互斥条件与文案一体迁自 LedgerPage，强相关不宜再拆碎片
/**
 * @file 账本页弹窗簇
 * @description 从 LedgerPage 原样迁出的确认/菜单/创建加入等弹窗组装，状态仍由页面 hooks 驱动。
 */
import type { Dispatch, SetStateAction } from 'react'
import LedgerActionMenuModal from '@/components/business/ledger/LedgerActionMenuModal'
import CrossSpaceStatsModal from '@/components/business/ledger/CrossSpaceStatsModal'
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
import BusyOverlay from '@/components/ui/BusyOverlay'
import ConfirmModal from '@/components/ui/ConfirmModal'
import DeleteLedgerOverlay from '@/components/ui/DeleteLedgerOverlay'
import type { useLedgerCreateJoinRename } from '@/hooks/useLedgerCreateJoinRename'
import type { useLedgerDanger } from '@/hooks/useLedgerDanger'
import type { useLedgerInvite } from '@/hooks/useLedgerInvite'
import type { useLedgerMembers } from '@/hooks/useLedgerMembers'
import type { useLedgerSelectMode } from '@/hooks/useLedgerSelectMode'

type FormApi = ReturnType<typeof useLedgerCreateJoinRename>
type DangerApi = ReturnType<typeof useLedgerDanger>
type InviteApi = ReturnType<typeof useLedgerInvite>
type MembersApi = ReturnType<typeof useLedgerMembers>
type SelectApi = ReturnType<typeof useLedgerSelectMode>

type Props = {
  userId: string
  busy: boolean
  rows: LedgerRow[]
  actionSpace: LedgerRow | null
  setActionSpace: Dispatch<SetStateAction<LedgerRow | null>>
  actionMenuOpen: boolean
  setActionMenuOpen: Dispatch<SetStateAction<boolean>>
  addMenuOpen: boolean
  setAddMenuOpen: Dispatch<SetStateAction<boolean>>
  statsOpen: boolean
  setStatsOpen: Dispatch<SetStateAction<boolean>>
  select: SelectApi
  form: FormApi
  members: MembersApi
  invite: InviteApi
  danger: DangerApi
}

/** @description 账本页全部弹窗与忙碌遮罩 */
export default function LedgerPageModals({
  userId,
  busy,
  rows,
  actionSpace,
  setActionSpace,
  actionMenuOpen,
  setActionMenuOpen,
  addMenuOpen,
  setAddMenuOpen,
  statsOpen,
  setStatsOpen,
  select,
  form,
  members,
  invite,
  danger,
}: Props) {
  return (
    <>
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
        title={actionSpace ? dangerTitle(actionSpace, userId) : '确认'}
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
      <DeleteLedgerOverlay
        open={danger.deleteProgressOpen}
        progress={danger.deleteProgress}
        total={danger.deleteTotal}
      />
      <BusyOverlay
        open={danger.isDeleting || select.batchDeleting}
        message="正在清理数据，请稍候..."
      />
    </>
  )
}
