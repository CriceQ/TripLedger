import type { SpaceMemberInfo } from '@/api/spaces'
import CenterModal from '@/components/ui/CenterModal'
import type { LedgerRow } from '@/components/business/ledger/types'

type Props = {
  open: boolean
  busy: boolean
  userId: string
  actionSpace: LedgerRow | null
  members: SpaceMemberInfo[]
  membersLoading: boolean
  onClose: () => void
  onSelectMember: (member: SpaceMemberInfo) => void
  onInvite: () => void
}

/** 账本成员列表 */
export default function LedgerMembersModal({
  open,
  busy,
  userId,
  actionSpace,
  members,
  membersLoading,
  onClose,
  onSelectMember,
  onInvite,
}: Props) {
  return (
    <CenterModal open={open} title="账本成员" onClose={onClose} showFooter={false}>
      <div className="space-y-0.5 px-5 pb-5 pt-2">
        {membersLoading ? (
          <p className="py-8 text-center text-sm font-light text-[#b0b8c4]">加载中…</p>
        ) : (
          members.map((member) => {
            const isSelf = member.userId === userId
            const canManage =
              Boolean(actionSpace?.isOwner) && !isSelf && !member.isOwner
            const rowClass =
              'flex w-full items-center gap-3 py-2.5 text-left transition-opacity'
            const content = (
              <>
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#d4d4cf]/50 bg-[#fafaf8] text-xs font-light text-[#4a5568]">
                  {member.letter}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <p className="truncate text-sm font-light text-[#4a5568]">
                      {member.name}
                    </p>
                    {isSelf ? (
                      <span className="shrink-0 text-[11px] font-light text-[#9ca3af]">
                        我
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] font-light text-[#9ca3af]">
                    {member.email || '—'}
                  </p>
                </div>
                {member.isOwner ? (
                  <span className="shrink-0 rounded-full bg-[#4a5568]/10 px-2 py-0.5 text-[11px] font-light text-[#4a5568]">
                    群主
                  </span>
                ) : canManage ? (
                  <span className="shrink-0 text-[11px] font-light text-[#c4c4c0]">›</span>
                ) : (
                  <span className="shrink-0 rounded-full bg-[#fafaf8] px-2 py-0.5 text-[11px] font-light text-[#787774]">
                    成员
                  </span>
                )}
              </>
            )
            return canManage ? (
              <button
                key={member.id}
                type="button"
                className={`${rowClass} cursor-pointer active:opacity-70`}
                disabled={busy}
                onClick={() => onSelectMember(member)}
              >
                {content}
              </button>
            ) : (
              <div key={member.id} className={rowClass}>
                {content}
              </div>
            )
          })
        )}
        {!membersLoading && members.length <= 1 ? (
          <p className="px-1 pb-1 pt-3 text-center text-[11px] font-light text-[#c4c4c0]">
            暂无其他成员，快去邀请吧
          </p>
        ) : null}
        <div className="mt-4 space-y-2">
          <button
            type="button"
            className={`flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-light transition-opacity active:opacity-70 disabled:opacity-50 ${
              members.length <= 1
                ? 'bg-[#4a5568] text-white'
                : 'border border-[#4a5568]/20 text-[#4a5568]'
            }`}
            disabled={busy || !actionSpace}
            onClick={onInvite}
          >
            邀请新成员
          </button>
          <button
            type="button"
            className="min-h-10 w-full text-sm font-light text-[#9ca3af] transition-opacity active:opacity-70"
            onClick={onClose}
          >
            关闭
          </button>
        </div>
      </div>
    </CenterModal>
  )
}
