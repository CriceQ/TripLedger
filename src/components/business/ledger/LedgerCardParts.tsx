/** @file LedgerCard 内部小部件（头像 / 多选框 / 更多图标） */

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
          ? 'border-[#4a5568] bg-[#4a5568] text-white'
          : 'border-[#d4d4cf] bg-white text-transparent'
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5}>
        <path d="M5.5 12.5 10 17l8.5-9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

/** 统一中性印章头像：未选暖白渐变+细边，选中深灰 */
export function LedgerAvatar({ name, active }: { name: string; active: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-medium ${
        active
          ? 'border border-[#4a5568] bg-[#4a5568] text-white'
          : 'border border-gray-200 bg-gradient-to-br from-white to-gray-50 text-[#4a5568]'
      }`}
    >
      {firstChar(name)}
    </span>
  )
}
