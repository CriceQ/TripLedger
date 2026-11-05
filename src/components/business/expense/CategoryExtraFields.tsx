/**
 * @file 交通 / 住宿 / 门票分类专属字段
 * @description
 * 挂在「项目/说明」下方；用 grid-template-rows 做展开收起。切换分类不清空已填值，切回仍可见。
 */
import type { Category } from '@/types'
import type { ExpenseMetadata } from '@/lib/expenseMetadata'

const metaCell =
  'flex min-h-11 w-full min-w-0 items-center gap-1.5 rounded-xl bg-[#f8fafc] px-3 py-2.5 text-[#475569]'
const metaInput =
  'min-w-0 flex-1 scroll-mb-28 border-0 bg-transparent text-sm font-light text-[#37352f] outline-none placeholder:text-[#9b9a97] focus:outline-none'

type CategoryExtraFieldsProps = {
  category: Category | ''
  metadata: ExpenseMetadata
  onMetaChange: (key: string, value: string) => void
}

function IconPin() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-[#94a3b8]" fill="none" stroke="currentColor" strokeWidth={1.5}>
      <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10z" strokeLinejoin="round" />
      <circle cx="12" cy="11" r="1.75" />
    </svg>
  )
}

function IconArrow() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-[#94a3b8]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  )
}

function IconTrain() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-[#94a3b8]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 15h16" />
      <path d="M6 15V8.5A2.5 2.5 0 0 1 8.5 6h7A2.5 2.5 0 0 1 18 8.5V15" />
      <path d="M8 18h8" />
      <circle cx="8.5" cy="12" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="12" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  )
}

function IconHotel() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-[#94a3b8]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 21V8l9-5 9 5v13" />
      <path d="M9 21v-7h6v7" />
    </svg>
  )
}

function IconTicket() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-[#94a3b8]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9a2 2 0 0 0 0 4v3.5A1.5 1.5 0 0 0 5.5 18h13a1.5 1.5 0 0 0 1.5-1.5V13a2 2 0 0 0 0-4V5.5A1.5 1.5 0 0 0 18.5 4h-13A1.5 1.5 0 0 0 4 5.5V9z" />
      <path d="M12 8v8" strokeDasharray="2 2" />
    </svg>
  )
}

/**
 * @description 按分类渲染专属输入；非交通/住宿/门票时塌缩高度为 0。
 */
export default function CategoryExtraFields({
  category,
  metadata,
  onMetaChange,
}: CategoryExtraFieldsProps) {
  const showTransport = category === '交通'
  const showLodging = category === '住宿'
  const showTicket = category === '门票'
  const open = showTransport || showLodging || showTicket

  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
        open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
      }`}
      aria-hidden={!open}
    >
      <div className="min-h-0 overflow-hidden">
        <div className="flex flex-col gap-2.5">
          {showTransport ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <label className={metaCell}>
                  <IconPin />
                  <input
                    className={metaInput}
                    type="text"
                    value={metadata.origin ?? ''}
                    onChange={(event) => onMetaChange('origin', event.target.value)}
                    placeholder="出发地"
                  />
                </label>
                <label className={metaCell}>
                  <IconArrow />
                  <input
                    className={metaInput}
                    type="text"
                    value={metadata.destination ?? ''}
                    onChange={(event) => onMetaChange('destination', event.target.value)}
                    placeholder="目的地"
                  />
                </label>
              </div>
              <label className={metaCell}>
                <IconTrain />
                <input
                  className={metaInput}
                  type="text"
                  value={metadata.transportNo ?? ''}
                  onChange={(event) => onMetaChange('transportNo', event.target.value)}
                  placeholder="航班 / 车次（选填）"
                />
              </label>
            </>
          ) : null}

          {showLodging ? (
            <label className={metaCell}>
              <IconHotel />
              <input
                className={metaInput}
                type="text"
                value={metadata.lodgingName ?? ''}
                onChange={(event) => onMetaChange('lodgingName', event.target.value)}
                placeholder="住哪家？如：全季 / 爱彼迎"
              />
            </label>
          ) : null}

          {showTicket ? (
            <label className={metaCell}>
              <IconTicket />
              <input
                className={metaInput}
                type="text"
                value={metadata.spot ?? ''}
                onChange={(event) => onMetaChange('spot', event.target.value)}
                placeholder="例如：故宫门票 2张"
                aria-label="景点/场馆名称"
              />
            </label>
          ) : null}
        </div>
      </div>
    </div>
  )
}
