/**
 * @file 设置 · 系统环境卡（服务器 / 关于拾旅）
 */
import { useState } from 'react'
import ServerConfigModal from '@/components/business/system/ServerConfigModal'
import UpdateModal from '@/components/business/system/UpdateModal'
import SettingsAboutModal from '@/components/business/settings/SettingsAboutModal'
import type { AppUpdateFlow } from '@/hooks/useAppUpdateFlow'
import { getCurrentPocketBaseUrl } from '@/api/pocketbase'
import {
  ChevronIcon,
  InfoIcon,
  RowIcon,
  ServerIcon,
  cardClass,
  rowBorder,
  rowClass,
  trailingClass,
} from '@/components/business/settings/settingsShared'

type SettingsSystemCardProps = {
  onLogout: () => void
  updateFlow: AppUpdateFlow
}

/**
 * @description 系统环境卡：服务器配置 + 关于拾旅（内含检查更新）。
 */
export default function SettingsSystemCard({
  onLogout,
  updateFlow,
}: SettingsSystemCardProps) {
  const {
    updatePromptOpen,
    updateState,
    updateInfo,
    versionLabel,
    updateBusy,
    checkForUpdate,
    confirmUpdateDownload,
    resetUpdateUi,
  } = updateFlow

  const [serverOpen, setServerOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [serverUrl, setServerUrl] = useState(() => getCurrentPocketBaseUrl())

  return (
    <>
      <section className={cardClass}>
        <button
          type="button"
          className={`${rowClass} ${rowBorder}`}
          onClick={() => setServerOpen(true)}
        >
          <RowIcon>
            <ServerIcon />
          </RowIcon>
          <span className="shrink-0 text-sm font-light text-[#4a5568]">服务器环境</span>
          <span className={`${trailingClass} flex-1 justify-end`}>
            <span className="truncate">{serverUrl}</span>
            <ChevronIcon />
          </span>
        </button>

        <button
          type="button"
          className={rowClass}
          onClick={() => setAboutOpen(true)}
        >
          <RowIcon>
            <InfoIcon />
          </RowIcon>
          <span className="min-w-0 flex-1 text-sm font-light text-[#4a5568]">关于拾旅</span>
          <ChevronIcon />
        </button>
      </section>

      <ServerConfigModal
        open={serverOpen}
        onClose={() => setServerOpen(false)}
        onSaved={(url) => {
          setServerUrl(url)
          onLogout()
        }}
      />

      <SettingsAboutModal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        versionLabel={versionLabel}
        updateBusy={updateBusy}
        updateState={updateState}
        onCheckUpdate={checkForUpdate}
      />

      <UpdateModal
        open={updatePromptOpen}
        state={updateState === 'available' ? 'available' : 'idle'}
        info={updateInfo}
        onClose={resetUpdateUi}
        onConfirm={() => {
          void confirmUpdateDownload()
        }}
      />
    </>
  )
}
