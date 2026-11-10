/**
 * @file 极简空状态
 * @description 线描插画 + 浅灰文案；用于流水 / 统计 / 筛选无数据等场景。
 */
import type { ReactNode } from 'react'

export type EmptyIllustration = 'leaf' | 'wallet' | 'calendar' | 'inbox'

type Props = {
  /** 线描插画种类 */
  illustration?: EmptyIllustration
  /** 主文案 */
  title: string
  /** 可选辅助说明 */
  hint?: string
  /** 图表内嵌等窄空间：更小插画与内边距 */
  compact?: boolean
  className?: string
  children?: ReactNode
}

const artClass = (compact: boolean) =>
  compact ? 'h-10 w-10 text-mute' : 'h-14 w-14 text-mute'

/** 一片叶子：安静、留白感 */
function LeafArt({ compact }: { compact: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={artClass(compact)}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M32 52c0-18 12-30 28-34-2 18-12 32-28 34Z" />
      <path d="M32 52C32 34 20 22 4 18c2 18 12 32 28 34Z" />
      <path d="M32 52V28" />
    </svg>
  )
}

/** 空钱包：记账场景 */
function WalletArt({ compact }: { compact: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={artClass(compact)}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="8" y="18" width="48" height="32" rx="6" />
      <path d="M8 26h48" />
      <circle cx="44" cy="38" r="2.5" fill="currentColor" stroke="none" />
      <path d="M16 18v-2a6 6 0 0 1 6-6h20a6 6 0 0 1 6 6v2" />
    </svg>
  )
}

/** 空日历：统计 / 热力 */
function CalendarArt({ compact }: { compact: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={artClass(compact)}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="10" y="14" width="44" height="40" rx="6" />
      <path d="M10 26h44" />
      <path d="M22 10v8" />
      <path d="M42 10v8" />
      <path d="M22 36h.01M32 36h.01M42 36h.01M22 44h.01M32 44h.01" />
    </svg>
  )
}

/** 空匣：通用无结果 */
function InboxArt({ compact }: { compact: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={artClass(compact)}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 28h16l4 8h8l4-8h16v20a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V28Z" />
      <path d="M8 28 14 12h36l6 16" />
    </svg>
  )
}

function Art({
  kind,
  compact,
}: {
  kind: EmptyIllustration
  compact: boolean
}) {
  if (kind === 'wallet') return <WalletArt compact={compact} />
  if (kind === 'calendar') return <CalendarArt compact={compact} />
  if (kind === 'inbox') return <InboxArt compact={compact} />
  return <LeafArt compact={compact} />
}

/** @description 极简空状态：线描 + 浅灰提示 */
export default function EmptyState({
  illustration = 'leaf',
  title,
  hint,
  compact = false,
  className = '',
  children,
}: Props) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'px-4 py-6' : 'px-6 py-14'
      } ${className}`}
      role="status"
    >
      <div className="opacity-40">
        <Art kind={illustration} compact={compact} />
      </div>
      <p
        className={`font-light tracking-wide text-mute ${
          compact ? 'mt-3 text-xs' : 'mt-5 text-sm'
        }`}
      >
        {title}
      </p>
      {hint ? (
        <p className="mt-1.5 max-w-[16rem] text-[11px] font-light leading-relaxed text-mute-soft">
          {hint}
        </p>
      ) : null}
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  )
}
