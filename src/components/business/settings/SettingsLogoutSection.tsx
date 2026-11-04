/**
 * @file 设置页退出登录
 * @description 退出按钮、版本页脚，以及确认退出弹窗。
 */
import { useState } from 'react'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'

type SettingsLogoutSectionProps = {
  /** 退出登录，由上层清会话。 */
  onLogout: () => void
  versionLabel: string
}

/**
 * @description 退出登录按钮和版本说明。确认后立刻清会话。
 */
export default function SettingsLogoutSection({
  onLogout,
  versionLabel,
}: SettingsLogoutSectionProps) {
  const [logoutOpen, setLogoutOpen] = useState(false)

  return (
    <>
      <div className="mt-10 space-y-4 pb-4">
        <div className="flex justify-center">
          <button
            type="button"
            className="w-2/3 rounded-lg border border-[#d4a0a0]/30 bg-transparent py-3 text-center text-sm font-light text-[#d4a0a0] transition-opacity active:opacity-70"
            onClick={() => setLogoutOpen(true)}
          >
            退出登录
          </button>
        </div>
        <p className="text-center text-[11px] font-light text-[#9ca3af]">
          拾旅 {versionLabel} · 旅行记账
        </p>
      </div>

      <CenterModal
        open={logoutOpen}
        title="确认退出当前账号吗？"
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false)
          // 立刻清会话，避免界面停在半退出状态（按钮已关、会话还在）
          // Clear immediately so the UI cannot linger in a half-logged-out state.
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
