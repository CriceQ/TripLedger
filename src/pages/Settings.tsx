/**
 * @file 设置页（个人中心）
 * @description
 * 展示昵称与邮箱、默认币种、行程结算开关、服务器地址和应用更新。
 * 未验证邮箱可重发验证信，冷却截止时间放在 localStorage，刷新后续倒计时。
 * Android 下载 APK 再调起安装；iOS 打开 App Store。更换服务器成功后立刻登出，避免旧 token 打到新 PocketBase。
 */
import { useState } from 'react'
import SettingsLogoutSection from '@/components/business/settings/SettingsLogoutSection'
import SettingsPreferencesSection from '@/components/business/settings/SettingsPreferencesSection'
import SettingsProfileSection from '@/components/business/settings/SettingsProfileSection'
import SettingsVerifyBanner from '@/components/business/settings/SettingsVerifyBanner'
import { useAppUpdateFlow } from '@/hooks/useAppUpdateFlow'

type SettingsProps = {
  /** 退出登录，或更换服务器后强制重新登录。 */
  onLogout: () => void
}

/**
 * @description 个人中心：资料、币种、结算开关、服务器与应用更新。
 * @param props.onLogout 退出或换服务器后由上层清会话
 */
export default function Settings({ onLogout }: SettingsProps) {
  // 验证邮件与改昵称共用忙态，避免两路请求同时打 users
  const [busy, setBusy] = useState(false)
  const updateFlow = useAppUpdateFlow()

  return (
    <div className="space-y-6">
      <header
        className="sticky top-0 z-40 bg-[#f5f5f4] px-6 pb-2"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
      >
        <h1 className="font-sans text-2xl font-extralight tracking-wide text-[#4a5568]">设置</h1>
        <p className="mt-1 text-xs font-light text-[#9ca3af]">个人中心</p>
      </header>

      <div className="space-y-6 px-6">
        <SettingsVerifyBanner busy={busy} setBusy={setBusy} />
        <SettingsProfileSection busy={busy} setBusy={setBusy} />
        <SettingsPreferencesSection onLogout={onLogout} updateFlow={updateFlow} />
        <SettingsLogoutSection onLogout={onLogout} versionLabel={updateFlow.versionLabel} />
      </div>
    </div>
  )
}
