/**
 * @file 设置页退出登录
 * @description 退出按钮、关于署名页脚，以及确认退出弹窗。
 */
import { useState } from 'react'
import SettingsAboutFooter from '@/components/business/settings/SettingsAboutFooter'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'

type SettingsLogoutSectionProps = {
  /** 退出登录，由上层清会话。 */
  onLogout: () => void
  versionLabel: string
}

/**
 * @description 退出登录按钮和关于署名。确认后立刻清会话。
 */
export default function SettingsLogoutSection({
  onLogout,
  versionLabel,
}: SettingsLogoutSectionProps) {
  const [logoutOpen, setLogoutOpen] = useState(false)

  return (
    <>
      <div className="mt-10 space-y-5 pb-4">
        <div className="flex justify-center">
          <button
            type="button"
            className="rounded-full px-5 py-2.5 text-center text-sm font-light text-[#d4a0a0] transition-colors active:bg-black/[0.03]"
            onClick={() => setLogoutOpen(true)}
          >
            退出登录
          </button>
        </div>
        <SettingsAboutFooter versionLabel={versionLabel} />
      </div>

      <CenterModal
        open={logoutOpen}
        title="确认退出当前账号吗？"
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false)
          onLogout()
          showToast('已退出登录')
        }}
        confirmLabel="退出"
        cancelLabel="取消"
      >
        <p className="px-5 py-3 text-center text-xs font-light text-[#9ca3af]">
          退出后需要重新登录才能同步账单
        </p>
      </CenterModal>
    </>
  )
}
