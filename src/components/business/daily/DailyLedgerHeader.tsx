/**
 * @file 日常账本 · 顶部 Header
 * @description 账本名称、更多、+支出/+收入；固定不随列表滚动。
 */
import { HeaderMoreToggle } from '@/components/ui/InlineSearch'
import type { TransactionType } from '@/types'

type Props = {
  title: string
  subtitle: string
  onOpenMore: () => void
  onAdd: (category?: string, transactionType?: TransactionType) => void
}

/** @description 日常顶栏：标题 + 双记账入口 */
export default function DailyLedgerHeader({
  title,
  subtitle,
  onOpenMore,
  onAdd,
}: Props) {
  return (
    <header
      className="z-40 w-full shrink-0 space-y-1 bg-[#fafaf8] px-6 pb-2"
      style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
    >
      <div className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 truncate font-sans text-2xl font-extralight tracking-wide text-slate-600">
          {title}
        </h1>
        <div className="flex shrink-0 items-center gap-1.5">
          <HeaderMoreToggle onClick={onOpenMore} />
          <button
            type="button"
            className="inline-flex h-9 shrink-0 items-center rounded-full bg-slate-600 px-2.5 text-xs font-medium text-white transition-[transform,opacity] active:scale-95 active:opacity-80"
            onClick={() => onAdd(undefined, 'expense')}
          >
            + 支出
          </button>
          <button
            type="button"
            className="inline-flex h-9 shrink-0 items-center rounded-full border border-slate-600/25 bg-white px-2.5 text-xs font-medium text-slate-600 transition-[transform,opacity] active:scale-95 active:opacity-80"
            onClick={() => onAdd(undefined, 'income')}
          >
            + 收入
          </button>
        </div>
      </div>
      <p className="truncate text-xs font-light text-gray-400">{subtitle}</p>
    </header>
  )
}
