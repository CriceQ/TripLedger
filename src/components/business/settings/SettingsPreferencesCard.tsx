/**
 * @file 设置 · 统计图 / 结算 / 保护账单
 * @description 偏好卡内图表+结算行，以及独立的「共享与安全」卡；保持原 DOM 分区。
 */
import { useState } from 'react'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'
import {
  readProtectMyExpenses,
  updateProtectMyExpenses,
} from '@/api/userPreferences'
import { useHapticsEnabled } from '@/hooks/useHapticsEnabled'
import {
  loadDefaultChartType,
  loadSettlementEnabled,
  saveDefaultChartType,
  saveSettlementEnabled,
  type SummaryChartType,
} from '@/lib/storage'
import SettingsQuickTagsRow from '@/components/business/settings/SettingsQuickTagsRow'
import SettingsTripCardStyleRow from '@/components/business/settings/SettingsTripCardStyleRow'
import {
  CalculatorIcon,
  ChartPieIcon,
  ChevronIcon,
  LockIcon,
  RowIcon,
  ToggleSwitch,
  VibrateIcon,
  cardClass,
  labelClass,
  rowBorder,
  rowClass,
  trailingClass,
} from '@/components/business/settings/settingsShared'

const CHART_OPTIONS: { value: SummaryChartType; short: string; label: string }[] = [
  { value: 'list', short: '文字', label: '文字列表' },
  { value: 'pie', short: '环形图', label: '环形占比图' },
  { value: 'line', short: '折线图', label: '折线趋势图' },
]

/**
 * @description 默认统计图 + 结算开关（无外层 section，由 Section 与货币行同卡）。
 */
export function SettingsPreferencesMainRows() {
  const [chartOpen, setChartOpen] = useState(false)
  const [defaultChartType, setDefaultChartType] = useState(loadDefaultChartType)
  const [settlementEnabled, setSettlementEnabled] = useState(loadSettlementEnabled)
  const { isHapticsEnabled, setHapticsEnabled } = useHapticsEnabled()

  const chartShort =
    CHART_OPTIONS.find((option) => option.value === defaultChartType)?.short ?? '文字'

  return (
    <>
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

      <SettingsTripCardStyleRow />
      <SettingsQuickTagsRow />

      <div className={`${rowClass} ${rowBorder}`}>
        <RowIcon>
          <CalculatorIcon />
        </RowIcon>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-light text-ink">开启行程结算</p>
          <p className="mt-0.5 text-[11px] font-light text-mute">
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

      <div className={rowClass}>
        <RowIcon>
          <VibrateIcon />
        </RowIcon>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-light text-ink">按键震动</p>
          <p className="mt-0.5 text-[11px] font-light text-mute">
            在自定义数字键盘敲击时提供触感反馈
          </p>
        </div>
        <ToggleSwitch
          checked={isHapticsEnabled}
          label="按键震动"
          onToggle={() => {
            const next = !isHapticsEnabled
            setHapticsEnabled(next)
            showToast(next ? '已开启按键震动' : '已关闭按键震动')
          }}
        />
      </div>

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
                    className="flex w-full items-center justify-between border-b border-line-soft py-3.5 text-left last:border-b-0 active:opacity-70"
                    onClick={() => {
                      if (option.value === defaultChartType) return
                      setDefaultChartType(option.value)
                      saveDefaultChartType(option.value)
                      showToast(`已切换为${option.label}`)
                    }}
                  >
                    <span
                      className={`text-sm font-light ${
                        selected ? 'text-ink-deep' : 'text-mute-warm'
                      }`}
                    >
                      {option.label}
                    </span>
                    {selected ? (
                      <span className="text-xs font-light text-ink">已选</span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </CenterModal>
    </>
  )
}

/**
 * @description 「共享与安全」卡：保护我的账单。
 */
export function SettingsProtectCard() {
  const [protectMyExpenses, setProtectMyExpenses] = useState(readProtectMyExpenses)
  const [protectBusy, setProtectBusy] = useState(false)

  return (
    <section className={cardClass}>
      <div className={rowClass}>
        <RowIcon>
          <LockIcon />
        </RowIcon>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-light text-ink">保护我的账单</p>
          <p className="mt-0.5 text-[11px] font-light text-mute">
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
  )
}

/**
 * @description 兼容默认导出：保护卡 + 主行（主行仍需由 Section 放进偏好卡）。
 */
export default function SettingsPreferencesCard() {
  return <SettingsProtectCard />
}
