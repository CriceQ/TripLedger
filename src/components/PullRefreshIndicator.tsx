/** Minimal grey spinner for pull-to-refresh (日系极简). */
export function PullRefreshSpinner({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`animate-spin ${className}`}
      fill="none"
      stroke="#7a8a9e"
      strokeWidth={1.5}
      strokeLinecap="round"
    >
      <path d="M12 3a9 9 0 1 1-6.364 15.364" />
      <path d="M12 3v3.2" />
    </svg>
  )
}

export function PullRefreshHint() {
  return (
    <div className="flex items-center justify-center py-3 opacity-70">
      <PullRefreshSpinner className="h-4 w-4 animate-none" />
    </div>
  )
}

export function PullRefreshRefreshing() {
  return (
    <div className="flex items-center justify-center py-3">
      <PullRefreshSpinner />
    </div>
  )
}
