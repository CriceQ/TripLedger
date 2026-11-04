/**
 * @file 下拉刷新指示器（日系极简灰环）
 * @description 供 react-simple-pull-to-refresh 的 pullingContent / refreshingContent 使用。
 */

/**
 * @description 旋转灰环；Hint 态可关掉 animate-spin 只作静态提示
 * @param props.className 尺寸与动画覆盖
 */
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

/** 下拉未松手：静止小环，提示「可刷新」 */
export function PullRefreshHint() {
  return (
    <div className="flex items-center justify-center py-3 opacity-70">
      <PullRefreshSpinner className="h-4 w-4 animate-none" />
    </div>
  )
}

/** 正在刷新：旋转环 */
export function PullRefreshRefreshing() {
  return (
    <div className="flex items-center justify-center py-3">
      <PullRefreshSpinner />
    </div>
  )
}
