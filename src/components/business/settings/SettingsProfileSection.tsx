/**
 * @file 设置页资料卡片
 * @description 展示头像字、昵称与邮箱，并在弹窗里把昵称写回 PocketBase users。
 */
import { useState, type Dispatch, type SetStateAction } from 'react'
import { pb } from '@/api/pocketbase'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'

/** 设置卡片：柔阴影与暖白表面 */
const cardClass =
  'rounded-2xl border border-gray-200/40 bg-white p-5 shadow-[0_4px_24px_rgba(0,0,0,0.02)]'

type SettingsProfileSectionProps = {
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
}

/** 昵称旁的编辑图标 */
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
      setUserName(String(updated.name ?? next).trim() || next)
      setNameEditOpen(false)
      showToast('昵称已更新')
    } catch (error) {
      showToast(error instanceof Error ? error.message : '昵称更新失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className={cardClass}>
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#eef2f7] text-lg font-medium text-[#4a5568]">
            {avatarLetter}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <p className="truncate text-lg font-medium text-[#1e293b]">{userName}</p>
              <button
                type="button"
                aria-label="编辑昵称"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f1f5f9] text-[#94a3b8] transition-colors active:bg-[#e2e8f0]"
                onClick={openNameEdit}
              >
                <EditIcon />
              </button>
            </div>
            <p className="mt-1 truncate text-xs font-light text-[#94a3b8]">
              {email || '未登录'}
            </p>
          </div>
        </div>
      </section>

      <CenterModal
        open={nameEditOpen}
        title="修改昵称"
        onClose={() => {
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
            maxLength={32}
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
