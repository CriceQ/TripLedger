/**
 * @file 设置页偏好卡片
 * @description 默认币种、行程结算开关、服务器环境，以及检查更新入口和对应弹窗。
 */
import { useState, type ReactNode } from 'react'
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

/** 设置卡片：柔阴影，与资料卡一致 */
const cardClass =
  'rounded-2xl border border-gray-200/40 bg-white px-4 shadow-[0_4px_24px_rgba(0,0,0,0.02)]'

type SettingsPreferencesSectionProps = {
  /** 更换服务器成功后强制重新登录。 */
  onLogout: () => void
  updateFlow: AppUpdateFlow
}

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

function RowIcon({ children }: { children: ReactNode }) {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center text-[#7a8a9e]">
      {children}
    </span>
  )
}

/** Lucide Wallet */
function WalletIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M19 7V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1" />
      <path d="M3 10h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <circle cx="16" cy="14" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Lucide Calculator */
function CalculatorIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="16" height="20" x="4" y="2" rx="2" />
      <path d="M8 6h8" />
      <path d="M16 14v4" />
      <path d="M16 10h.01" />
      <path d="M12 10h.01" />
      <path d="M8 10h.01" />
      <path d="M12 14h.01" />
      <path d="M8 14h.01" />
      <path d="M12 18h.01" />
      <path d="M8 18h.01" />
    </svg>
  )
}

/** Lucide Server */
function ServerIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="20" height="8" x="2" y="2" rx="2" ry="2" />
      <rect width="20" height="8" x="2" y="14" rx="2" ry="2" />
      <path d="M6 6h.01" />
      <path d="M6 18h.01" />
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
          className="flex w-full items-center gap-3 border-b border-[#f1f5f9] py-4 text-left"
          onClick={() => setCurrencyOpen(true)}
        >
          <RowIcon>
            <WalletIcon />
          </RowIcon>
          <span className="min-w-0 flex-1 text-sm font-light text-[#4a5568]">默认币种</span>
          <span className="flex items-center gap-1 text-xs font-light text-[#9ca3af]">
            {defaultCurrency}
            <ChevronIcon />
          </span>
        </button>

        <div className="flex items-center gap-3 border-b border-[#f1f5f9] py-4">
          <RowIcon>
            <CalculatorIcon />
          </RowIcon>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-light text-[#4a5568]">开启行程结算</p>
            <p className="mt-0.5 text-[11px] font-light text-[#94a3b8]">
              在行程详情顶栏显示结算入口
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settlementEnabled}
            aria-label="开启行程结算"
            className={`relative h-7 w-[2.875rem] shrink-0 rounded-full transition-colors duration-200 ${
              settlementEnabled ? 'bg-[#4a5568]' : 'bg-[#e2e8f0]'
            }`}
            onClick={() => {
              const next = !settlementEnabled
              setSettlementEnabled(next)
              saveSettlementEnabled(next)
              showToast(next ? '已开启行程结算' : '已关闭行程结算')
            }}
          >
            <span
              className={`absolute top-[3px] left-[3px] h-[22px] w-[22px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
                settlementEnabled ? 'translate-x-[1.125rem]' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          className="flex w-full items-center gap-3 border-b border-[#f1f5f9] py-4 text-left"
          onClick={() => setServerOpen(true)}
        >
          <RowIcon>
            <ServerIcon />
          </RowIcon>
          <span className="shrink-0 text-sm font-light text-[#4a5568]">服务器环境</span>
          <span className="flex min-w-0 flex-1 items-center justify-end gap-1 text-xs font-light text-[#9ca3af]">
            <span className="truncate">{serverUrl}</span>
            <ChevronIcon />
          </span>
        </button>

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
