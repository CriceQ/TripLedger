/**
 * @file 日常流水 · 按天分组列表
 * @description 跨月分割线 + 日期表头（左日期 / 右汇总）+ 当日账单卡片。
 */
import ExpenseList from '@/components/business/expense/ExpenseList'
import type { Expense } from '@/types'
import {
  formatFlowDayLabel,
  formatFlowMonthDivider,
  type FlowDaySection,
} from '@/utils/dailyFlowDays'
import type { MonthKey } from '@/utils/dailyFlow'

type Props = {
  sections: FlowDaySection[]
  resetKey: number
  onEdit: (id: string) => void
  onCopy?: (id: string) => void
  onDelete: (id: string) => void | Promise<void>
  /** 绑定日分区 DOM，供滚动联动顶栏月份 */
  bindDayRef: (dayKey: string, monthKey: MonthKey, node: HTMLElement | null) => void
}

/** @description 微信式按天分组渲染 */
export default function DailyFlowDayList({
  sections,
  resetKey,
  onEdit,
  onCopy,
  onDelete,
  bindDayRef,
}: Props) {
  return (
    <>
      {sections.map((section, index) => {
        const prevMonth = index > 0 ? sections[index - 1]?.monthKey : null
        const showMonthDivider =
          prevMonth != null && prevMonth !== section.monthKey

        return (
          <section
            key={section.dayKey}
            ref={(node) =>
              bindDayRef(section.dayKey, section.monthKey, node)
            }
            data-month-key={section.monthKey}
            data-day-key={section.dayKey}
            className="soft-enter mb-1"
          >

            {showMonthDivider ? (
              <p className="py-3 text-center text-[11px] font-light tracking-wide text-stone-300">
                {formatFlowMonthDivider(section.monthKey)}
              </p>
            ) : null}

            {/* 日期表头：左日期；右当日进出汇总（需可读，勿用过淡灰） */}
            <div className="mb-3 flex items-baseline justify-between gap-3 px-0.5 pt-2">
              <p className="min-w-0 truncate text-[13px] font-medium tracking-tight text-slate-600">
                {formatFlowDayLabel(section.dayKey)}
              </p>
              <p className="shrink-0 text-[12px] font-medium tabular-nums tracking-tight text-slate-500">
                <span className="text-mute">出</span>{' '}
                {(Number.isFinite(section.expenseSum)
                  ? section.expenseSum
                  : 0
                ).toFixed(2)}
                <span className="mx-1.5 text-stone-300" aria-hidden>
                  ·
                </span>
                <span className="text-mute">入</span>{' '}
                {(Number.isFinite(section.incomeSum)
                  ? section.incomeSum
                  : 0
                ).toFixed(2)}
              </p>
            </div>

            {section.expenses.length > 0 ? (
              <ExpenseList
                expenses={section.expenses as Expense[]}
                resetKey={resetKey}
                onEdit={onEdit}
                onCopy={onCopy}
                onDelete={onDelete}
              />
            ) : null}
          </section>
        )
      })}
    </>
  )
}
