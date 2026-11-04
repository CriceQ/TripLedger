/**
 * @file 全局统一返回按钮
 * @description
 * 线描左箭头 + 44px 透明热区，无白底圆影。
 * 二级页顶栏一律用本组件，避免「&lt; 返回」与圆形底混用。
 */

type BackButtonProps = {
  onClick: () => void
  /** 覆盖默认无障碍文案 */
  'aria-label'?: string
  className?: string
}

/**
 * @description 顶栏返回：仅图标，点击热区 44×44
 */
export default function BackButton({
  onClick,
  'aria-label': ariaLabel = '返回',
  className = '',
}: BackButtonProps) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#4a5568] transition-colors active:bg-black/5 ${className}`}
      onClick={onClick}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-6 w-6"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}
