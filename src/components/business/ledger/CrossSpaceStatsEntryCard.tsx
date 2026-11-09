/**
 * @file 账本页顶部「全局数据统计」入口卡
 */
type Props = {
  onClick: () => void
}

/** 极简入口：点开跨账本汇总弹窗 */
export default function CrossSpaceStatsEntryCard({ onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-2xl border border-[#d4d4cf]/50 bg-white px-4 py-3 text-left transition-opacity active:opacity-70"
    >
      <div className="min-w-0">
        <p className="text-sm font-light text-[#4a5568]">全局数据统计</p>
        <p className="mt-0.5 text-[11px] font-light text-[#9ca3af]">
          查看所有账本汇总
        </p>
      </div>
      <span className="shrink-0 text-sm font-light text-[#c4c0ba]" aria-hidden>
        ›
      </span>
    </button>
  )
}
