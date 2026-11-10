/**
 * @file LedgerCard 内部小部件（头像 / 多选框 / 更多图标）
 */
import type { SpaceType } from '@/types'

export function firstChar(name: string): string {
  return Array.from(name.trim())[0] || '?'
}

export function MoreIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  )
}

export function CheckBox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
        checked
          ? 'border-ink bg-ink text-white'
          : 'border-hairline/40 bg-white text-transparent'
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5}>
        <path d="M5.5 12.5 10 17l8.5-9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

/** 日常浅橘 / 旅行浅蓝；选中态仍用深墨印章 */
export function LedgerAvatar({
  name,
  active,
  spaceType = 'travel',
}: {
  name: string
  active: boolean
  spaceType?: SpaceType
}) {
  const idleTone =
    spaceType === 'daily'
      ? 'border-orange-100 bg-orange-50 text-amber-700'
      : 'border-sky-100 bg-sky-50 text-sky-700'

  return (
    <span
      aria-hidden="true"
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-medium ${
        active ? 'border border-ink bg-ink text-white' : `border ${idleTone}`
      }`}
    >
      {firstChar(name)}
    </span>
  )
}
