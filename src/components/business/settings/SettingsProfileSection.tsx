/**
 * @file 设置页账户卡片
 * @description 资料展示 + ActionSheet（改昵称 / 退出）；不做多账号切换。
 */
import { useState, type Dispatch, type SetStateAction } from 'react'
import { pb } from '@/api/pocketbase'
import ActionSheet from '@/components/ui/ActionSheet'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'
import { LogOutIcon, PencilIcon } from '@/components/layout/icons'
import { ChevronIcon } from '@/components/business/settings/settingsShared'

const cardClass =
  'rounded-2xl border border-gray-200/40 bg-white p-5 shadow-[0_4px_24px_rgba(0,0,0,0.02)]'

type SettingsProfileSectionProps = {
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
  onLogout: () => void
}

/**
 * @description 账户管理入口：点整张卡片打开菜单。
 */
export default function SettingsProfileSection({
  busy,
  setBusy,
  onLogout,
}: SettingsProfileSectionProps) {
  const email = String(pb.authStore.record?.email ?? '')
  const userId = String(pb.authStore.record?.id ?? '')
  const [menuOpen, setMenuOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [nameEditOpen, setNameEditOpen] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [userName, setUserName] = useState(
    () => String(pb.authStore.record?.name ?? '').trim() || '我',
  )
  const avatarLetter = userName.slice(0, 1).toUpperCase()

  function openAccountMenu() {
    setMenuOpen(true)
  }

  function openNameEdit() {
    const current = String(pb.authStore.record?.name ?? '').trim() || userName
    setNameDraft(current === '我' ? '' : current)
    setNameEditOpen(true)
  }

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
        <button
          type="button"
          className="flex w-full items-center gap-4 text-left transition-opacity active:opacity-80"
          onClick={openAccountMenu}
          aria-label="账户管理"
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#eef2f7] text-lg font-medium text-[#4a5568]">
            {avatarLetter}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-medium text-[#1e293b]">{userName}</p>
            <p className="mt-1 truncate text-xs font-light text-[#94a3b8]">
              {email || '未登录'}
            </p>
          </div>
          <ChevronIcon />
        </button>
      </section>

      <ActionSheet
        open={menuOpen}
        title="账户管理"
        onClose={() => setMenuOpen(false)}
        actions={[
          {
            label: '修改昵称',
            icon: <PencilIcon />,
            onClick: openNameEdit,
          },
          {
            label: '退出登录',
            icon: <LogOutIcon />,
            danger: true,
            onClick: () => setLogoutOpen(true),
          },
        ]}
      />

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

      <CenterModal
        open={logoutOpen}
        title="确定退出登录吗？"
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false)
          onLogout()
          showToast('已退出登录')
        }}
        confirmLabel="退出"
        cancelLabel="取消"
      >
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          退出后将清除当前设备的登录状态与本地草稿，确定退出吗？
        </p>
      </CenterModal>
    </>
  )
}
