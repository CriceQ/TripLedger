/**
 * @file 设置页偏好 / 安全 / 系统卡片
 * @description
 * 三卡分组：偏好（货币、统计图、结算）、共享与安全、系统环境。
 * 「货币设置」：默认记账币种、基准币种、全局汇率中心、金额旁显示样式。
 */
import { useState, type ReactNode } from 'react'
import { getCurrentPocketBaseUrl } from '@/api/pocketbase'
import CenterModal from '@/components/ui/CenterModal'
import ServerConfigModal from '@/components/ui/ServerConfigModal'
import { showToast } from '@/components/ui/Toast'
import UpdateModal from '@/components/ui/UpdateModal'
import type { AppUpdateFlow } from '@/hooks/useAppUpdateFlow'
import {
  readProtectMyExpenses,
  updateProtectMyExpenses,
} from '@/api/userPreferences'
import {
  useExchangeRates,
  useExchangeRatesMeta,
} from '@/hooks/useFx'
import {
  loadBaseCurrency,
  loadCurrencyDisplayMode,
  loadDefaultChartType,
  loadDefaultCurrency,
  loadExchangeRates,
  loadSettlementEnabled,
  saveBaseCurrency,
  saveCurrencyDisplayMode,
  saveDefaultChartType,
  saveDefaultCurrency,
  saveExchangeRate,
  saveExchangeRatesMeta,
  saveSettlementEnabled,
  type CurrencyDisplayMode,
  type SummaryChartType,
} from '@/storage'
import { CURRENCIES } from '@/types'
import {
  currencySymbols,
  formatAmountWithCurrency,
  type CurrencyCode,
} from '@/utils/currencyDisplay'
import {
  ensureGlobalExchangeRates,
  formatRateDisplay,
  todayKey,
} from '@/utils/fetchExchangeRate'
import SettingsAboutUpdateRow from '@/components/business/settings/SettingsAboutUpdateRow'

const CHART_OPTIONS: { value: SummaryChartType; short: string; label: string }[] = [
  { value: 'list', short: '文字', label: '文字列表' },
  { value: 'pie', short: '环形图', label: '环形占比图' },
  { value: 'line', short: '折线图', label: '折线趋势图' },
]

const PREVIEW_AMOUNT = 150

const cardClass =
  'rounded-2xl border border-gray-200/40 bg-white px-4 shadow-[0_4px_24px_rgba(0,0,0,0.02)]'

const rowClass = 'flex w-full items-center gap-3 py-4 text-left'
const rowBorder = 'border-b border-[#f1f5f9]'
const labelClass = 'min-w-0 flex-1 text-sm font-light text-[#4a5568]'
const trailingClass = 'flex min-w-0 items-center gap-1 text-xs font-light text-[#9ca3af]'

type SettingsPreferencesSectionProps = {
  onLogout: () => void
  updateFlow: AppUpdateFlow
}

function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="h-4 w-4 shrink-0 text-[#9ca3af]"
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

const iconSvgProps = {
  'aria-hidden': true as const,
  viewBox: '0 0 24 24',
  className: 'h-5 w-5',
  fill: 'none' as const,
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

function WalletIcon() {
  return (
    <svg {...iconSvgProps}>
      <path d="M19 7V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1" />
      <path d="M3 10h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <circle cx="16" cy="14" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

function ChartPieIcon() {
  return (
    <svg {...iconSvgProps}>
      <path d="M21 12c.552 0 1.005-.449.95-.998a10 10 0 0 0-8.953-8.951c-.55-.055-.998.398-.998.95v8a1 1 0 0 0 1 1z" />
      <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
    </svg>
  )
}

function CalculatorIcon() {
  return (
    <svg {...iconSvgProps}>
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

function LockIcon() {
  return (
    <svg {...iconSvgProps}>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  )
}

function ServerIcon() {
  return (
    <svg {...iconSvgProps}>
      <rect width="20" height="8" x="2" y="2" rx="2" ry="2" />
      <rect width="20" height="8" x="2" y="14" rx="2" ry="2" />
      <path d="M6 6h.01" />
      <path d="M6 18h.01" />
    </svg>
  )
}

function ToggleSwitch({
  checked,
  label,
  onToggle,
}: {
  checked: boolean
  label: string
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`relative h-7 w-[2.875rem] shrink-0 rounded-full transition-colors duration-200 ${
        checked ? 'bg-[#4a5568]' : 'bg-[#e2e8f0]'
      }`}
      onClick={onToggle}
    >
      <span
        className={`absolute top-[3px] left-[3px] h-[22px] w-[22px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-[1.125rem]' : 'translate-x-0'
        }`}
      />
    </button>
  )
}

function moneyStatus(code: string): string {
  const symbol =
    code in currencySymbols ? currencySymbols[code as CurrencyCode] : code
  return `${code} (${symbol})`
}

function symbolFor(code: string): string {
  return code in currencySymbols
    ? currencySymbols[code as CurrencyCode]
    : code
}

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4 text-[#4a5568]"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

/**
 * @description 偏好 / 安全 / 系统三卡；更新流来自上层 useAppUpdateFlow。
 */
export default function SettingsPreferencesSection({
  onLogout,
  updateFlow,
}: SettingsPreferencesSectionProps) {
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

  const [moneyOpen, setMoneyOpen] = useState(false)
  const [tempCurrency, setTempCurrency] = useState(loadDefaultCurrency)
  const [tempBaseCurrency, setTempBaseCurrency] = useState(loadBaseCurrency)
  const [tempDisplayMode, setTempDisplayMode] =
    useState<CurrencyDisplayMode>(loadCurrencyDisplayMode)
  const [chartOpen, setChartOpen] = useState(false)
  const [serverOpen, setServerOpen] = useState(false)
  const [serverUrl, setServerUrl] = useState(() => getCurrentPocketBaseUrl())
  const [defaultCurrency, setDefaultCurrency] = useState(loadDefaultCurrency)
  const [baseCurrency, setBaseCurrency] = useState(loadBaseCurrency)
  const [currencyDisplayMode, setCurrencyDisplayMode] = useState(loadCurrencyDisplayMode)
  const [defaultChartType, setDefaultChartType] = useState(loadDefaultChartType)
  const [settlementEnabled, setSettlementEnabled] = useState(loadSettlementEnabled)
  const [protectMyExpenses, setProtectMyExpenses] = useState(readProtectMyExpenses)
  const [protectBusy, setProtectBusy] = useState(false)
  const [ratesBusy, setRatesBusy] = useState(false)
  const globalRates = useExchangeRates()
  const ratesMeta = useExchangeRatesMeta()
  const [manualRateTexts, setManualRateTexts] = useState<Record<string, string>>({})

  const chartShort =
    CHART_OPTIONS.find((option) => option.value === defaultChartType)?.short ?? '文字'
  const tempSymbol = symbolFor(tempCurrency)
  const codePreview = formatAmountWithCurrency(
    PREVIEW_AMOUNT,
    tempCurrency,
    'code',
  )
  const symbolPreview = formatAmountWithCurrency(
    PREVIEW_AMOUNT,
    tempCurrency,
    'symbol',
  )

  function openMoneyModal() {
    setTempCurrency(defaultCurrency)
    setTempBaseCurrency(baseCurrency)
    setTempDisplayMode(currencyDisplayMode)
    const seeded: Record<string, string> = {}
    for (const code of CURRENCIES) {
      if (code === baseCurrency) continue
      const rate = globalRates[code]
      if (rate != null) seeded[code] = formatRateDisplay(rate)
    }
    setManualRateTexts(seeded)
    setMoneyOpen(true)
    void ensureGlobalExchangeRates(false)
  }

  function closeMoneyModal() {
    setMoneyOpen(false)
  }

  async function refreshGlobalRates() {
    if (ratesBusy) return
    setRatesBusy(true)
    try {
      const result = await ensureGlobalExchangeRates(true)
      if (result.ok) {
        const next: Record<string, string> = {}
        const fresh = loadExchangeRates()
        for (const code of CURRENCIES) {
          if (code === tempBaseCurrency) continue
          const rate = fresh[code]
          if (rate != null) next[code] = formatRateDisplay(rate)
        }
        setManualRateTexts(next)
        showToast(result.fromCache ? '已是今日最新汇率' : '汇率已更新')
      } else {
        showToast(result.error)
      }
    } finally {
      setRatesBusy(false)
    }
  }

  function commitManualRates() {
    let saved = 0
    for (const code of CURRENCIES) {
      if (code === tempBaseCurrency) continue
      const text = (manualRateTexts[code] ?? '').trim()
      if (!text) continue
      const n = Number(text.replace(/,/g, ''))
      if (!Number.isFinite(n) || n <= 0) continue
      saveExchangeRate(code, n)
      saved += 1
    }
    if (saved > 0) {
      saveExchangeRatesMeta({ day: todayKey(), base: tempBaseCurrency })
      showToast('已保存手动汇率')
    }
  }

  function commitMoneyModal() {
    const currencyChanged = tempCurrency !== defaultCurrency
    const baseChanged = tempBaseCurrency !== baseCurrency
    const modeChanged = tempDisplayMode !== currencyDisplayMode
    if (currencyChanged) {
      setDefaultCurrency(tempCurrency)
      saveDefaultCurrency(tempCurrency)
    }
    if (baseChanged) {
      setBaseCurrency(tempBaseCurrency)
      saveBaseCurrency(tempBaseCurrency)
    }
    if (modeChanged) {
      setCurrencyDisplayMode(tempDisplayMode)
      saveCurrencyDisplayMode(tempDisplayMode)
    }
    commitManualRates()
    setMoneyOpen(false)
    if (currencyChanged || baseChanged || modeChanged) {
      showToast('货币设置已更新')
    }
    if (baseChanged) {
      void ensureGlobalExchangeRates(true)
    }
  }

  return (
    <>
      <div className="space-y-3">
        {/* 卡片一：偏好 */}
        <section className={cardClass}>
          <button
            type="button"
            className={`${rowClass} ${rowBorder}`}
            onClick={openMoneyModal}
          >
            <RowIcon>
              <WalletIcon />
            </RowIcon>
            <span className={labelClass}>货币设置</span>
            <span className={trailingClass}>
              <span className="truncate">
                {moneyStatus(defaultCurrency)}
                {baseCurrency !== defaultCurrency
                  ? ` · 基准 ${baseCurrency}`
                  : ''}
              </span>
              <ChevronIcon />
            </span>
          </button>

          <button
            type="button"
            className={`${rowClass} ${rowBorder}`}
            onClick={() => setChartOpen(true)}
          >
            <RowIcon>
              <ChartPieIcon />
            </RowIcon>
            <span className={labelClass}>默认统计图</span>
            <span className={trailingClass}>
              {chartShort}
              <ChevronIcon />
            </span>
          </button>

          <div className={`${rowClass}`}>
            <RowIcon>
              <CalculatorIcon />
            </RowIcon>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-light text-[#4a5568]">开启行程结算</p>
              <p className="mt-0.5 text-[11px] font-light text-[#94a3b8]">
                在行程详情顶栏显示结算入口
              </p>
            </div>
            <ToggleSwitch
              checked={settlementEnabled}
              label="开启行程结算"
              onToggle={() => {
                const next = !settlementEnabled
                setSettlementEnabled(next)
                saveSettlementEnabled(next)
                showToast(next ? '已开启行程结算' : '已关闭行程结算')
              }}
            />
          </div>
        </section>

        {/* 卡片二：共享与安全 */}
        <section className={cardClass}>
          <div className={rowClass}>
            <RowIcon>
              <LockIcon />
            </RowIcon>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-light text-[#4a5568]">保护我的账单</p>
              <p className="mt-0.5 text-[11px] font-light text-[#94a3b8]">
                开启后，其他人将无法修改或删除由你创建的账单。
              </p>
            </div>
            <ToggleSwitch
              checked={protectMyExpenses}
              label="保护我的账单"
              onToggle={() => {
                if (protectBusy) return
                const next = !protectMyExpenses
                const prev = protectMyExpenses
                setProtectMyExpenses(next)
                setProtectBusy(true)
                void updateProtectMyExpenses(next)
                  .then(() => {
                    showToast(next ? '已开启账单保护' : '已关闭账单保护')
                  })
                  .catch((error) => {
                    setProtectMyExpenses(prev)
                    showToast(
                      error instanceof Error ? error.message : '同步失败，请重试',
                    )
                  })
                  .finally(() => {
                    setProtectBusy(false)
                  })
              }}
            />
          </div>
        </section>

        {/* 卡片三：系统环境 */}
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

          <SettingsAboutUpdateRow
            updateBusy={updateBusy}
            updateState={updateState}
            versionLabel={versionLabel}
            checkForUpdate={checkForUpdate}
          />
        </section>
      </div>

      <CenterModal
        open={moneyOpen}
        title="货币设置"
        onClose={closeMoneyModal}
        showFooter={false}
      >
        <div className="space-y-5 px-5 pb-5 pt-1">
          <div>
            <p className="mb-1 text-[11px] font-light tracking-wide text-[#94a3b8]">
              默认记账币种
            </p>
            <p className="mb-2.5 text-[10px] font-light text-[#cbd5e1]">
              记一笔时默认选中的币种（可临时改成日元等）
            </p>
            <div className="flex flex-wrap gap-2">
              {CURRENCIES.map((currency) => {
                const selected = currency === tempCurrency
                return (
                  <button
                    key={currency}
                    type="button"
                    className={`rounded-full border px-3 py-1.5 text-sm font-light transition-opacity active:opacity-70 ${
                      selected
                        ? 'border-[#4a5568]/40 bg-[#4a5568]/10 text-[#4a5568]'
                        : 'border-[#d4d4cf]/80 text-[#787774]'
                    }`}
                    onClick={() => setTempCurrency(currency)}
                  >
                    {currency}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="border-t border-[#f1f5f9] pt-4">
            <p className="mb-1 text-[11px] font-light tracking-wide text-[#94a3b8]">
              基准币种（折算用）
            </p>
            <p className="mb-2.5 text-[10px] font-light text-[#cbd5e1]">
              通常为本国货币；外币账单会按汇率折算到此币种显示
            </p>
            <div className="flex flex-wrap gap-2">
              {CURRENCIES.map((currency) => {
                const selected = currency === tempBaseCurrency
                return (
                  <button
                    key={currency}
                    type="button"
                    className={`rounded-full border px-3 py-1.5 text-sm font-light transition-opacity active:opacity-70 ${
                      selected
                        ? 'border-[#4a5568]/40 bg-[#4a5568]/10 text-[#4a5568]'
                        : 'border-[#d4d4cf]/80 text-[#787774]'
                    }`}
                    onClick={() => setTempBaseCurrency(currency)}
                  >
                    {currency}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="border-t border-[#f1f5f9] pt-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-light tracking-wide text-[#94a3b8]">
                  全局汇率（1 外币 = N {tempBaseCurrency}）
                </p>
                <p className="mt-0.5 text-[10px] font-light text-[#cbd5e1]">
                  {ratesMeta.day
                    ? `缓存日 ${ratesMeta.day}${
                        ratesMeta.base ? ` · 基准 ${ratesMeta.base}` : ''
                      }`
                    : '尚未拉取；可点刷新或手动填写'}
                </p>
              </div>
              <button
                type="button"
                disabled={ratesBusy}
                className="shrink-0 rounded-full border border-[#d4d4cf]/80 px-2.5 py-1 text-[11px] font-light text-[#64748b] transition-opacity active:opacity-70 disabled:opacity-40"
                onClick={() => {
                  void refreshGlobalRates()
                }}
              >
                {ratesBusy ? '刷新中…' : '刷新'}
              </button>
            </div>
            <div className="space-y-2">
              {CURRENCIES.filter((code) => code !== tempBaseCurrency).map((code) => (
                <div
                  key={code}
                  className="flex items-baseline gap-1.5 text-sm font-light text-[#787774]"
                >
                  <span className="w-10 shrink-0 tabular-nums">{code}</span>
                  <span className="shrink-0 text-[#cbd5e1]">=</span>
                  <input
                    className="min-w-0 flex-1 appearance-none border-b border-[#e2e8f0] bg-transparent px-0.5 py-0.5 text-sm font-light tabular-nums text-[#4a5568] outline-none placeholder:text-[#cbd5e1] focus:border-[#94a3b8] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min={0}
                    placeholder="自动"
                    value={manualRateTexts[code] ?? ''}
                    onChange={(event) => {
                      const value = event.target.value
                      setManualRateTexts((current) => ({
                        ...current,
                        [code]: value,
                      }))
                    }}
                  />
                  <span className="shrink-0 tabular-nums text-[#94a3b8]">
                    {tempBaseCurrency}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-[#f1f5f9] pt-4">
            <p className="mb-2.5 text-[11px] font-light tracking-wide text-[#94a3b8]">
              金额旁显示
            </p>
            <ul className="flex flex-col">
              {(
                [
                  {
                    value: 'code' as const,
                    label: `国际代码（如 ${tempCurrency}）`,
                    preview: codePreview,
                  },
                  {
                    value: 'symbol' as const,
                    label: `货币符号（如 ${tempSymbol}）`,
                    preview: symbolPreview,
                  },
                ] as const
              ).map((option) => {
                const selected = option.value === tempDisplayMode
                return (
                  <li key={option.value}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`flex w-full items-center justify-between border-b border-[#f1f5f9] py-3.5 text-left last:border-b-0 active:opacity-70 ${
                        selected ? 'bg-[#f8fafc]/80' : ''
                      }`}
                      onClick={() => setTempDisplayMode(option.value)}
                    >
                      <span
                        className={`min-w-0 text-sm font-light ${
                          selected ? 'text-[#1e293b]' : 'text-[#787774]'
                        }`}
                      >
                        {option.label}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span
                          className={`text-sm tabular-nums ${
                            selected
                              ? 'font-medium text-[#4a5568]'
                              : 'font-light text-[#94a3b8]'
                          }`}
                        >
                          {option.preview}
                        </span>
                        {selected ? <CheckIcon /> : <span className="h-4 w-4" />}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>

          <button
            type="button"
            className="w-full rounded-xl bg-[#4a5568] py-2.5 text-center text-sm font-light text-white transition-opacity active:opacity-80"
            onClick={commitMoneyModal}
          >
            完成
          </button>
        </div>
      </CenterModal>

      <CenterModal
        open={chartOpen}
        title="默认统计图"
        onClose={() => setChartOpen(false)}
        showFooter={false}
      >
        <div className="px-5 pb-4 pt-1">
          <ul className="flex flex-col">
            {CHART_OPTIONS.map((option) => {
              const selected = option.value === defaultChartType
              return (
                <li key={option.value}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between border-b border-[#f1f5f9] py-3.5 text-left last:border-b-0 active:opacity-70"
                    onClick={() => {
                      setDefaultChartType(option.value)
                      saveDefaultChartType(option.value)
                      setChartOpen(false)
                      showToast(`默认统计图已设为${option.short}`)
                    }}
                  >
                    <span
                      className={`text-sm font-light ${
                        selected ? 'text-[#1e293b]' : 'text-[#787774]'
                      }`}
                    >
                      {option.label}
                    </span>
                    {selected ? (
                      <span className="text-xs font-light text-[#4a5568]">已选</span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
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
