/**
 * @file 设置 · 货币设置行与弹窗（默认币种 / 基准币 / 汇率 / 显示样式）
 * @description 只渲染行按钮 + 弹窗，不包外层 section，以便与图表/结算同卡。
 */
import { useState } from 'react'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'
import {
  useExchangeRates,
  useExchangeRatesMeta,
} from '@/hooks/useFx'
import {
  loadBaseCurrency,
  loadCurrencyDisplayMode,
  loadDefaultCurrency,
  loadExchangeRates,
  saveBaseCurrency,
  saveCurrencyDisplayMode,
  saveDefaultCurrency,
  saveExchangeRate,
  saveExchangeRatesMeta,
  type CurrencyDisplayMode,
} from '@/lib/storage'
import { CURRENCIES } from '@/types'
import { formatAmountWithCurrency } from '@/utils/currencyDisplay'
import {
  ensureGlobalExchangeRates,
  formatRateDisplay,
  todayKey,
} from '@/utils/fetchExchangeRate'
import {
  CheckIcon,
  ChevronIcon,
  RowIcon,
  WalletIcon,
  labelClass,
  moneyStatus,
  rowBorder,
  rowClass,
  symbolFor,
  trailingClass,
} from '@/components/business/settings/settingsShared'

const PREVIEW_AMOUNT = 150

/**
 * @description 「货币设置」行 + 完整货币弹窗。
 */
export default function SettingsCurrencyCard() {
  const [moneyOpen, setMoneyOpen] = useState(false)
  const [tempCurrency, setTempCurrency] = useState(loadDefaultCurrency)
  const [tempBaseCurrency, setTempBaseCurrency] = useState(loadBaseCurrency)
  const [tempDisplayMode, setTempDisplayMode] =
    useState<CurrencyDisplayMode>(loadCurrencyDisplayMode)
  const [defaultCurrency, setDefaultCurrency] = useState(loadDefaultCurrency)
  const [baseCurrency, setBaseCurrency] = useState(loadBaseCurrency)
  const [currencyDisplayMode, setCurrencyDisplayMode] = useState(loadCurrencyDisplayMode)
  const [ratesBusy, setRatesBusy] = useState(false)
  const globalRates = useExchangeRates()
  const ratesMeta = useExchangeRatesMeta()
  const [manualRateTexts, setManualRateTexts] = useState<Record<string, string>>({})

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
    </>
  )
}
