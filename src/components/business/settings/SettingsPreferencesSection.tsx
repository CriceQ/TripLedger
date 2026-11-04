/**
 * @file 设置页偏好卡片
 * @description 默认币种、行程结算开关、服务器环境，以及检查更新入口和对应弹窗。
 */
import { useState } from 'react'
import { getCurrentPocketBaseUrl } from '@/api/pocketbase'
import CenterModal from '@/components/ui/CenterModal'
import ServerConfigModal from '@/components/ui/ServerConfigModal'
import { showToast } from '@/components/ui/Toast'
import UpdateModal from '@/components/ui/UpdateModal'
import type { AppUpdateFlow } from '@/hooks/useAppUpdateFlow'
import {
  loadDefaultCurrency,
  loadSettlementEnabled,
  saveDefaultCurrency,
  saveSettlementEnabled,
} from '@/storage'
import { CURRENCIES } from '@/types'
import SettingsAboutUpdateRow from '@/components/business/settings/SettingsAboutUpdateRow'

/** 设置卡片：浅边框和极轻阴影，和账本页卡片同一套表面。 */
const cardClass =
  'rounded-2xl border border-gray-200/50 bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)]'

type SettingsPreferencesSectionProps = {
  /** 更换服务器成功后强制重新登录。 */
  onLogout: () => void
  updateFlow: AppUpdateFlow
}

/** 行尾箭头，仅装饰。 */
function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="h-4 w-4 text-[#9ca3af]"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M7.5 5 12.5 10 7.5 15" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * @description 币种、结算、服务器与检查更新。更新状态来自上层的 useAppUpdateFlow。
 */
export default function SettingsPreferencesSection({
  onLogout,
  updateFlow,
}: SettingsPreferencesSectionProps) {
  const {
    updatePromptOpen,
    updateState,
    updateInfo,
    updateCached,
    downloadProgress,
    versionLabel,
    updateBusy,
    checkForUpdate,
    confirmUpdateDownload,
    resetUpdateUi,
  } = updateFlow
  const [currencyOpen, setCurrencyOpen] = useState(false)
  const [serverOpen, setServerOpen] = useState(false)
  const [serverUrl, setServerUrl] = useState(() => getCurrentPocketBaseUrl())
  const [defaultCurrency, setDefaultCurrency] = useState(loadDefaultCurrency)
  const [settlementEnabled, setSettlementEnabled] = useState(loadSettlementEnabled)

  return (
    <>
      <section className={cardClass}>
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
          onClick={() => setCurrencyOpen(true)}
        >
          <span className="text-sm font-light text-[#4a5568]">默认币种</span>
          <span className="flex items-center gap-1 text-xs font-light text-[#9ca3af]">
            {defaultCurrency}
            <ChevronIcon />
          </span>
        </button>
        <div className="border-b border-[#d4d4cf]/60" />
        <div className="flex min-h-11 items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-light text-[#4a5568]">开启行程结算</p>
            <p className="mt-0.5 text-[11px] font-light text-[#9ca3af]">
              在行程详情顶栏显示结算入口
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settlementEnabled}
            aria-label="开启行程结算"
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${
              settlementEnabled ? 'bg-[#4a5568]' : 'bg-[#d4d4cf]'
            }`}
            onClick={() => {
              const next = !settlementEnabled
              setSettlementEnabled(next)
              saveSettlementEnabled(next)
              showToast(next ? '已开启行程结算' : '已关闭行程结算')
            }}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                settlementEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
        <div className="border-b border-[#d4d4cf]/60" />
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
          onClick={() => setServerOpen(true)}
        >
          <span className="shrink-0 text-sm font-light text-[#4a5568]">服务器环境</span>
          <span className="flex min-w-0 items-center gap-1 text-xs font-light text-[#9ca3af]">
            <span className="truncate">{serverUrl}</span>
            <ChevronIcon />
          </span>
        </button>
        <div className="border-b border-[#d4d4cf]/60" />
        <SettingsAboutUpdateRow
          updateBusy={updateBusy}
          updateState={updateState}
          versionLabel={versionLabel}
          checkForUpdate={checkForUpdate}
        />
      </section>

      <CenterModal
        open={currencyOpen}
        title="默认币种"
        onClose={() => setCurrencyOpen(false)}
        showFooter={false}
      >
        <div className="px-5 pb-5 pt-2">
          <div className="flex flex-wrap gap-2">
            {CURRENCIES.map((currency) => {
              const selected = currency === defaultCurrency
              return (
                <button
                  key={currency}
                  type="button"
                  className={`rounded-full border px-3 py-1.5 text-sm font-light transition-opacity active:opacity-70 ${
                    selected
                      ? 'border-[#4a5568]/40 bg-[#4a5568]/10 text-[#4a5568]'
                      : 'border-[#d4d4cf]/80 text-[#787774]'
                  }`}
                  onClick={() => {
                    setDefaultCurrency(currency)
                    saveDefaultCurrency(currency)
                    setCurrencyOpen(false)
                    showToast(`默认币种已设为 ${currency}`)
                  }}
                >
                  {currency}
                </button>
              )
            })}
          </div>
        </div>
      </CenterModal>

      <ServerConfigModal
        open={serverOpen}
        onClose={() => setServerOpen(false)}
        onSaved={(url) => {
          // 换服务器后旧 token 对不上新 PocketBase，必须登出再登录
          setServerUrl(url)
          onLogout()
        }}
      />

      <UpdateModal
        open={updatePromptOpen}
        state={
          updateState === 'downloading' || updateState === 'installing'
            ? updateState
            : 'available'
        }
        info={updateInfo}
        cached={updateCached}
        downloadProgress={downloadProgress}
        onClose={() => {
          // 下载或安装中禁止关掉，避免用户以为取消了但仍在写 APK / 调起安装
          if (updateState === 'downloading' || updateState === 'installing') return
          resetUpdateUi()
        }}
        onConfirm={() => {
          void confirmUpdateDownload()
        }}
      />
    </>
  )
}
