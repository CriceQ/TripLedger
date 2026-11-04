/**
 * @file 设置页资料卡片
 * @description 展示头像字、昵称与邮箱，并在弹窗里把昵称写回 PocketBase users。
 */
import { useState, type Dispatch, type SetStateAction } from 'react'
import { pb } from '@/api/pocketbase'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'

/** 设置卡片：浅边框和极轻阴影，和账本页卡片同一套表面。 */
const cardClass =
  'rounded-2xl border border-gray-200/50 bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)]'

type SettingsProfileSectionProps = {
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
}

/** 昵称旁的编辑图标，仅装饰。 */
function EditIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  )
}

/**
 * @description 个人资料：头像字、昵称、邮箱，以及修改昵称弹窗。
 */
export default function SettingsProfileSection({ busy, setBusy }: SettingsProfileSectionProps) {
  const email = String(pb.authStore.record?.email ?? '')
  const userId = String(pb.authStore.record?.id ?? '')
  const [nameEditOpen, setNameEditOpen] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  // 昵称为空时用「我」占位，避免头像和标题空白
  const [userName, setUserName] = useState(
    () => String(pb.authStore.record?.name ?? '').trim() || '我',
  )
  const avatarLetter = userName.slice(0, 1).toUpperCase()

  /**
   * 打开昵称编辑。当前展示名若只是占位「我」，输入框留空，避免把占位写回服务器。
   */
  function openNameEdit() {
    const current = String(pb.authStore.record?.name ?? '').trim() || userName
    setNameDraft(current === '我' ? '' : current)
    setNameEditOpen(true)
  }

  /**
   * 把昵称写回 PocketBase users，并同步 authStore。
   * 失败只 toast，不关弹窗，方便改完重试。
   */
  async function saveDisplayName() {
    const next = nameDraft.trim()
    // 空白昵称不提交，避免把 name 更新成空串
    if (!next) {
      showToast('请输入昵称')
      return
    }
    if (!userId || busy) return
    if (next === userName) {
      setNameEditOpen(false)
      return
    }
    setBusy(true)
    try {
      const updated = await pb.collection('users').update(userId, { name: next })
      pb.authStore.save(pb.authStore.token, updated)
      // 服务端没回 name 时用刚提交的昵称，再空则仍用 next，避免标题变空白
      setUserName(String(updated.name ?? next).trim() || next)
      setNameEditOpen(false)
      showToast('昵称已更新')
    } catch (error) {
      // update 失败（校验或网络）：展示 Error.message，否则用固定兜底，编辑框保持打开
      showToast(error instanceof Error ? error.message : '昵称更新失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className={cardClass}>
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#fafaf8] text-base font-light text-[#787774]">
            {avatarLetter}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <p className="truncate text-base font-light text-[#4a5568]">{userName}</p>
              <button
                type="button"
                aria-label="编辑昵称"
                className="inline-flex shrink-0 items-center justify-center p-0.5 text-[#c4c4c0] transition-opacity active:opacity-60"
                onClick={openNameEdit}
              >
                <EditIcon />
              </button>
            </div>
            <p className="mt-0.5 truncate text-xs font-light text-[#9ca3af]">
              {/* 未登录或 record 无邮箱时显示占位，避免空白行 */}
              {email || '未登录'}
            </p>
          </div>
        </div>
      </section>

      <CenterModal
        open={nameEditOpen}
        title="修改昵称"
        onClose={() => {
          // 保存请求未结束时不准关，避免用户以为取消了但 update 仍会写回
          if (busy) return
          setNameEditOpen(false)
        }}
        onConfirm={() => {
          void saveDisplayName()
        }}
        confirmLabel="保存"
        cancelLabel="取消"
        confirmDisabled={busy}
      >
        <div className="px-5 pb-2 pt-1">
          <input
            className="h-11 w-full rounded-lg border border-[#d4d4cf]/80 bg-[#fafaf8] px-3 text-sm font-light text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400/40"
            placeholder="输入昵称"
            maxLength={32} // 32：昵称输入上限，避免超长 name 打到 users.update
            value={nameDraft}
            autoFocus
            onChange={(event) => setNameDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              void saveDisplayName()
            }}
          />
        </div>
      </CenterModal>
    </>
  )
}
