/**
 * @file 设置页偏好 / 安全 / 系统卡片（外壳）
 * @description 组合货币 / 偏好主行 / 保护卡 / 系统卡；DOM 分区与拆分前一致。
 */
import type { AppUpdateFlow } from '@/hooks/useAppUpdateFlow'
import SettingsCurrencyCard from '@/components/business/settings/SettingsCurrencyCard'
import SettingsDataSecurityCard from '@/components/business/settings/SettingsDataSecurityCard'
import {
  SettingsPreferencesMainRows,
  SettingsProtectCard,
} from '@/components/business/settings/SettingsPreferencesCard'
import SettingsSystemCard from '@/components/business/settings/SettingsSystemCard'
import { cardClass } from '@/components/business/settings/settingsShared'

type SettingsPreferencesSectionProps = {
  onLogout: () => void
  updateFlow: AppUpdateFlow
}

/**
 * @description 偏好 / 安全 / 系统三卡；更新流来自上层 useAppUpdateFlow。
 */
export default function SettingsPreferencesSection({
  onLogout,
  updateFlow,
}: SettingsPreferencesSectionProps) {
  return (
    <div className="space-y-3">
      {/* 卡片一：偏好（货币 + 统计图 + 足迹卡片 + 结算 + 按键震动） */}
      <section className={cardClass}>
        <SettingsCurrencyCard />
        <SettingsPreferencesMainRows />
      </section>

      {/* 卡片二：共享与安全 */}
      <SettingsProtectCard />

      {/* 卡片三：数据与安全（完整备份 / 恢复） */}
      <SettingsDataSecurityCard />

      {/* 卡片四：系统环境 */}
      <SettingsSystemCard onLogout={onLogout} updateFlow={updateFlow} />
    </div>
  )
}
