/**
 * @file 列表页筛选与导入导出
 * @description
 * 月份选项从账单日期派生并按新到旧排列，非法日期跳过。
 * 地点联想没有关键字时不展开全量，避免一聚焦就刷出很长的菜单。
 * 导入走隐藏的 file input；选完清空 value，才能再次选中同一个文件。
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { DROPDOWN_PANEL } from '@/components/ui/dropdownStyles'
import LineSelect from '@/components/ui/LineSelect'
import type { Expense } from '@/types'

/**
 * @description 列表页筛选条件：按月份 + 地点关键字。
 */
export type ExpenseFilters = {
  /** YYYY-MM；空串表示全部时间。 */
  period: string
  location: string
}

const lineField =
  'w-full min-w-0 border-b border-[#d4d4cf] bg-transparent px-0 py-1.5 text-sm font-light text-[#4a5568] transition-colors duration-500 ease-in-out focus:outline-none focus:border-b-gray-400 placeholder:text-[#9ca3af]'

const fieldLabel = 'mb-1.5 block text-xs font-light text-[#9ca3af]'

/** min-h-[44px]：满足触控最小点击区域，避免导出/导入难点。 */
const actionButton =
  'flex items-center gap-1.5 text-sm font-light text-[#787774] hover:text-[#4a5568] active:opacity-70 transition-colors duration-500 min-h-[44px] py-2'

/** 导出图标。线宽 1.5 与全站细描边图标一致，避免默认 2px 过粗。 */
function DownloadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 4v11" strokeLinecap="round" />
      <path d="M8 11l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 20h14" strokeLinecap="round" />
    </svg>
  )
}

/** 导入图标。线宽 1.5，与导出图标同一描边重量。 */
function UploadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 20V9" strokeLinecap="round" />
      <path d="M8 13l4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 4h14" strokeLinecap="round" />
    </svg>
  )
}

/**
 * @description
 * 从账单日期抽出可用月份选项；非法日期跳过。
 * 新→旧排序，方便先点最近月份。
 * @param expenses 用来派生月份的账单
 * @returns 含「全部时间」的选项，月份值是 YYYY-MM
 */
function periodOptions(expenses: Expense[]) {
  const months = new Set<string>()
  for (const expense of expenses) {
    const match = /^(\d{4})-(\d{2})/.exec(expense.date)
    if (!match) continue
    months.add(`${match[1]}-${match[2]}`)
  }

  return [
    { value: '', label: '全部时间' },
    ...[...months].sort((a, b) => b.localeCompare(a)).map((month) => ({
      value: month,
      // Number 去掉前导零：01 → 1月
      label: `${month.slice(0, 4)}年${Number(month.slice(5))}月`,
    })),
  ]
}

/**
 * @description 去重地点并按中文排序，供地点联想下拉使用。
 * @param expenses 账单全集
 * @returns 非空地点，zh 排序
 */
function knownLocations(expenses: Expense[]) {
  return [...new Set(expenses.map((expense) => expense.location.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'zh'),
  )
}

type FiltersProps = {
  filters: ExpenseFilters
  /** 用于派生月份/地点选项的账单全集。 */
  expenses: Expense[]
  onChange: (filters: ExpenseFilters) => void
  onExport: () => void
  onImport: (file: File) => void
}

/**
 * @description 列表页筛选与导入导出栏：月份下拉 + 地点联想 + CSV 导入导出。
 * @param props.filters 当前筛选状态
 * @param props.expenses 派生选项的数据源
 * @param props.onChange 筛选变更
 * @param props.onExport 导出 CSV
 * @param props.onImport 导入选中的文件
 * @returns 时间、地点筛选和导入导出按钮
 */
export default function Filters({ filters, expenses, onChange, onExport, onImport }: FiltersProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const locationRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const [open, setOpen] = useState(false)
  // 月份和地点只随账单集合变化；改地点关键字重渲染时不必重扫全表
  const periods = useMemo(() => periodOptions(expenses), [expenses])
  const locations = useMemo(() => knownLocations(expenses), [expenses])
  const query = filters.location.trim().toLowerCase()
  // 无关键字时不展示全量列表，避免一聚焦就刷出很长菜单。
  const matches = query
    ? locations.filter((location) => location.toLowerCase().includes(query))
    : []
  const showList = open && matches.length > 0

  // 联想打开时才监听外部点击与 Escape；关闭不挂监听，避免全局事件常驻挡住后续操作
  useEffect(() => {
    if (!open) return

    function onPointerDown(event: MouseEvent) {
      if (!locationRef.current?.contains(event.target as Node)) setOpen(false)
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div className="border-t border-[#d4d4cf]/60 pt-8">
      <div className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <label className="block min-w-0 flex-1">
            <span className={fieldLabel}>时间</span>
            <LineSelect
              allowClear={false}
              options={periods}
              placeholder="全部时间"
              value={filters.period}
              onChange={(period) => onChange({ ...filters, period })}
            />
          </label>
          <div className="flex shrink-0 items-center gap-3">
            <button className={actionButton} type="button" onClick={onExport}>
              <DownloadIcon />
              导出
            </button>
            <button
              className={actionButton}
              type="button"
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadIcon />
              导入
            </button>
            <input
              ref={fileInputRef}
              className="hidden"
              type="file"
              accept=".csv"
              onChange={(event) => {
                const file = event.target.files?.[0]
                // 取消选择时 files 为空，不调用导入
                if (file) onImport(file)
                // 清空 value，才能再次选择同一文件触发 change。
                event.target.value = ''
              }}
            />
          </div>
        </div>

        <div ref={locationRef} className="relative min-w-0">
          <label className="block">
            <span className={fieldLabel}>地点</span>
            <input
              className={`${lineField} h-10`}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showList}
              aria-controls={listId}
              placeholder="城市/地点"
              value={filters.location}
              onChange={(event) => {
                onChange({ ...filters, location: event.target.value })
                setOpen(true)
              }}
              onFocus={() => setOpen(true)}
            />
          </label>
          {showList ? (
            <div id={listId} role="listbox" className={DROPDOWN_PANEL}>
              {matches.map((location) => (
                <button
                  key={location}
                  type="button"
                  role="option"
                  aria-selected={location === filters.location}
                  className={`flex min-h-11 w-full items-center px-3 text-left text-base font-light focus:outline-none ${
                    location === filters.location ? 'text-[#37352f]' : 'text-[#787774]'
                  }`}
                  // 防止 mousedown 抢焦导致列表先关、click 丢失。
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onChange({ ...filters, location })
                    setOpen(false)
                  }}
                >
                  {location}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
