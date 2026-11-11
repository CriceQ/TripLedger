/**
 * @file 设置页共享样式与图标（Preferences 各卡复用）
 */
import type { ReactNode } from 'react'
import {
  currencySymbols,
  type CurrencyCode,
} from '@/utils/currencyDisplay'

export const cardClass =
  'rounded-2xl border border-hairline/40 bg-white px-4 shadow-paper'

export const rowClass = 'flex w-full items-center gap-3 py-4 text-left'
export const rowBorder = 'border-b border-line-soft'
export const labelClass = 'min-w-0 flex-1 text-sm font-light text-ink'
export const trailingClass = 'flex min-w-0 items-center gap-1 text-xs font-light text-mute-soft'

export function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="h-4 w-4 shrink-0 text-mute-soft"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M7.5 5 12.5 10 7.5 15" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function RowIcon({ children }: { children: ReactNode }) {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center text-ink-soft">
      {children}
    </span>
  )
}

export const iconSvgProps = {
  'aria-hidden': true as const,
  viewBox: '0 0 24 24',
  className: 'h-5 w-5',
  fill: 'none' as const,
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

export function WalletIcon() {
  return (
    <svg {...iconSvgProps}>
      <path d="M19 7V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1" />
      <path d="M3 10h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <circle cx="16" cy="14" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function ChartPieIcon() {
  return (
    <svg {...iconSvgProps}>
      <path d="M21 12c.552 0 1.005-.449.95-.998a10 10 0 0 0-8.953-8.951c-.55-.055-.998.398-.998.95v8a1 1 0 0 0 1 1z" />
      <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
    </svg>
  )
}

export function CalculatorIcon() {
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

export function LockIcon() {
  return (
    <svg {...iconSvgProps}>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  )
}

/** 快捷标签管理 */
export function QuickTagsIcon() {
  return (
    <svg {...iconSvgProps}>
      <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.412 2.412 0 0 0 3.412 0l5.586-5.586a2.412 2.412 0 0 0 0-3.412z" />
      <circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />
    </svg>
  )
}

/** 足迹卡片样式（邮票 / 明信片） */
export function TripCardStyleIcon() {
  return (
    <svg {...iconSvgProps}>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <path d="M3 10h18" />
      <path d="M10 5v14" />
    </svg>
  )
}

/** 触感 / 按键震动 */
export function VibrateIcon() {
  return (
    <svg {...iconSvgProps}>
      <rect width="10" height="16" x="7" y="4" rx="2" />
      <path d="M4 8v8" />
      <path d="M20 8v8" />
      <path d="M1 10v4" />
      <path d="M23 10v4" />
    </svg>
  )
}

export function ServerIcon() {
  return (
    <svg {...iconSvgProps}>
      <rect width="20" height="8" x="2" y="2" rx="2" ry="2" />
      <rect width="20" height="8" x="2" y="14" rx="2" ry="2" />
      <path d="M6 6h.01" />
      <path d="M6 18h.01" />
    </svg>
  )
}

/** Lucide Info：圆圈 + i */
export function InfoIcon() {
  return (
    <svg {...iconSvgProps}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  )
}

export function ToggleSwitch({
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
        checked ? 'bg-ink' : 'bg-line'
      }`}
      onClick={onToggle}
    >
      <span
        className={`absolute top-[3px] left-[3px] h-[22px] w-[22px] rounded-full bg-white shadow-paper-sm transition-transform duration-200 ${
          checked ? 'translate-x-[1.125rem]' : 'translate-x-0'
        }`}
      />
    </button>
  )
}

export function moneyStatus(code: string): string {
  const symbol =
    code in currencySymbols ? currencySymbols[code as CurrencyCode] : code
  return `${code} (${symbol})`
}

export function symbolFor(code: string): string {
  return code in currencySymbols
    ? currencySymbols[code as CurrencyCode]
    : code
}

export function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4 text-ink"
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
