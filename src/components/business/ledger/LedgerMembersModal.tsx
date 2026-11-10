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
          <p className="py-8 text-center text-sm font-light text-mute">加载中…</p>
        ) : (
          members.map((member) => {
            const isSelf = member.userId === userId
            const canManage =
              Boolean(actionSpace?.isOwner) && !isSelf && !member.isOwner
            const rowClass =
              'flex w-full items-center gap-3 py-2.5 text-left transition-opacity'
            const content = (
              <>
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-hairline/50 bg-paper text-xs font-light text-ink">
                  {member.letter}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <p className="truncate text-sm font-light text-ink">
                      {member.name}
                    </p>
                    {isSelf ? (
                      <span className="shrink-0 text-[11px] font-light text-mute-soft">
                        我
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] font-light text-mute-soft">
                    {member.email || '—'}
                  </p>
                </div>
                {member.isOwner ? (
                  <span className="shrink-0 rounded-full bg-ink/10 px-2 py-0.5 text-[11px] font-light text-ink">
                    群主
                  </span>
                ) : canManage ? (
                  <span className="shrink-0 text-[11px] font-light text-mute-warm-soft">›</span>
                ) : (
                  <span className="shrink-0 rounded-full bg-paper px-2 py-0.5 text-[11px] font-light text-mute-warm">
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
          <p className="px-1 pb-1 pt-3 text-center text-[11px] font-light text-mute-warm-soft">
            暂无其他成员，快去邀请吧
          </p>
        ) : null}
        <div className="mt-4 space-y-2">
          <button
            type="button"
            className={`flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-light transition-opacity active:opacity-70 disabled:opacity-50 ${
              members.length <= 1
                ? 'bg-ink text-white'
                : 'border border-ink/20 text-ink'
            }`}
            disabled={busy || !actionSpace}
            onClick={onInvite}
          >
            邀请新成员
          </button>
        </div>
      </div>
    </CenterModal>
  )
}
