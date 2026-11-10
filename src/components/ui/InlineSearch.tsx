/**
 * @file 页头原地搜索 + 统一操作区控件（搜索圆钮 / 新建胶囊）
 */
import { useEffect, useRef, type ReactNode } from 'react'

export function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

type SearchToggleProps = {
  onClick: () => void
  className?: string
}

/** 页头右侧搜索入口：白底圆钮 + 浅边 + 轻阴影 */
export function SearchToggle({ onClick, className = '' }: SearchToggleProps) {
  return (
    <button
      type="button"
      aria-label="搜索"
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line-soft bg-white text-ink-soft shadow-paper-sm transition-[transform,opacity] active:scale-95 active:opacity-80 ${className}`}
      onClick={onClick}
    >
      <SearchIcon />
    </button>
  )
}

type HeaderMoreToggleProps = {
  onClick: () => void
  className?: string
}

/** 页头右侧更多：与搜索同款白底圆钮，内放三点 */
export function HeaderMoreToggle({
  onClick,
  className = '',
}: HeaderMoreToggleProps) {
  return (
    <button
      type="button"
      aria-label="更多"
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line-soft bg-white text-ink-soft shadow-paper-sm transition-[transform,opacity] active:scale-95 active:opacity-80 ${className}`}
      onClick={onClick}
    >
      <MoreDotsIcon />
    </button>
  )
}

function MoreDotsIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px]"
      fill="currentColor"
    >
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </svg>
  )
}

type HeaderCreateButtonProps = {
  label: string
  onClick: () => void
  'aria-label'?: string
}

/** 页头右侧新建：深灰蓝胶囊，与足迹/账本共用 */
export function HeaderCreateButton({
  label,
  onClick,
  'aria-label': ariaLabel,
}: HeaderCreateButtonProps) {
  return (
    <button
      type="button"
      aria-label={ariaLabel ?? label}
      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-ink px-4 text-sm font-medium text-white transition-[transform,opacity] active:scale-95 active:opacity-80"
      onClick={onClick}
    >
      <PlusIcon />
      {label}
    </button>
  )
}

/** 页头右侧操作组：搜索 + 新建，垂直居中对齐大标题 */
export function HeaderActionGroup({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 items-center gap-3">{children}</div>
}

type InlineSearchFieldProps = {
  query: string
  placeholder?: string
  onChange: (value: string) => void
  onCancel: () => void
}

/** 展开后的极简搜索行：左图标、底线输入、右取消 */
export function InlineSearchField({
  query,
  placeholder = '搜索',
  onChange,
  onCancel,
}: InlineSearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  return (
    <div className="soft-enter flex min-w-0 flex-1 items-center gap-3">
      <label className="flex min-w-0 flex-1 items-center gap-2 border-b border-hairline/40 pb-1.5">
        <span className="shrink-0 text-mute-warm-soft">
          <SearchIcon />
        </span>
        <input
          ref={inputRef}
          className="min-w-0 flex-1 border-0 bg-transparent text-base font-light text-ink-body outline-none placeholder:text-mute-warm-soft focus:outline-none"
          value={query}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <button
        type="button"
        className="shrink-0 text-sm font-light text-mute-soft transition-opacity active:opacity-60"
        onClick={onCancel}
      >
        取消
      </button>
    </div>
  )
}
