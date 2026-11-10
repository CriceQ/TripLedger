/**
 * @file 底部四 Tab 导航
 * @description
 * 固定底栏；`hidden` 时滑出并禁点（如全屏扫码、强制配置）。
 * 第二个 Tab 文案随账本类型：日常「明细」/ 旅行「足迹」。
 */

/** 记账 Tab 图标 */
function PenIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M14 5.5 18.5 10 9 19.5H4.5V15L14 5.5Z" />
      <path d="M4 21.5h16" />
    </svg>
  )
}

/** 明细/足迹 Tab 图标（列表样式共用） */
function ListIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <circle cx="5" cy="6" r="1" />
      <path d="M9 6h11" />
      <circle cx="5" cy="12" r="1" />
      <path d="M9 12h11" />
      <circle cx="5" cy="18" r="1" />
      <path d="M9 18h11" />
    </svg>
  )
}

/** 账本 Tab 图标 */
function BookIcon() {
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
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      <path d="M8 7h8M8 11h6" />
    </svg>
  )
}

/** 设置 Tab 图标 */
function SettingIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M4.9 6.4l1.6 1.6M17.5 16l1.6 1.6M3.5 12h2.2M18.3 12h2.2M4.9 17.6l1.6-1.6M17.5 8l1.6-1.6" />
    </svg>
  )
}

/** 主 Tab 定义；list 的 label 由 spaceType 动态覆盖 */
export const TABS = [
  { id: 'entry', label: '记账', icon: PenIcon },
  { id: 'list', label: '明细', icon: ListIcon },
  { id: 'ledger', label: '账本', icon: BookIcon },
  { id: 'settings', label: '设置', icon: SettingIcon },
] as const

export type TabId = (typeof TABS)[number]['id']

type BottomNavProps = {
  activeTab: TabId
  onChange: (tab: TabId) => void
  /** true 时整栏滑出并 pointer-events-none */
  hidden?: boolean
  /**
   * 当前账本类型：日常 →「明细」；旅行 →「足迹」。
   * 未传时回落「明细」。
   */
  spaceType?: 'daily' | 'travel'
}

/**
 * @description 底部导航栏
 */
export default function BottomNav({
  activeTab,
  onChange,
  hidden = false,
  spaceType = 'daily',
}: BottomNavProps) {
  const listLabel = spaceType === 'travel' ? '足迹' : '明细'

  return (
    <nav
      className={`fixed bottom-0 inset-x-0 z-10 border-t border-hairline/40 bg-canvas pb-[max(env(safe-area-inset-bottom),var(--sab,0px))] transition-all duration-300 ease-out ${
        hidden
          ? 'pointer-events-none translate-y-full opacity-0'
          : 'translate-y-0 opacity-100'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-lg items-stretch">
        {TABS.map((tab) => {
          const Icon = tab.icon
          const selected = tab.id === activeTab
          const label = tab.id === 'list' ? listLabel : tab.label
          return (
            <button
              key={tab.id}
              type="button"
              aria-label={label}
              aria-current={selected ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-1 text-xs font-light transition-[color,transform] duration-300 ease-out active:scale-95 ${
                selected
                  ? 'text-ink-body'
                  : 'text-mute-warm-soft hover:text-mute-warm'
              }`}
              onClick={() => onChange(tab.id)}
            >
              <span
                className={`inline-flex transition-transform duration-300 ease-[cubic-bezier(0.34,1.2,0.64,1)] ${
                  selected ? 'scale-110' : 'scale-100'
                }`}
              >
                <Icon />
              </span>
              <span className="transition-colors duration-300 ease-out">
                {label}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
