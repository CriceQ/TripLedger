/**
 * @file 选择行程弹层
 * @description
 * 行程名常见格式「城市名YYYY年M月」；展示时拆成城市 + 周期，便于扫读。
 * 正则只剥末尾年月，避免误伤城市名中的数字。
 */
import CenterModal from '@/components/ui/CenterModal'

type TripPickerSheetProps = {
  open: boolean
  trips: readonly string[]
  value?: string
  onClose: () => void
  onSelect: (name: string) => void
  /** 有则在列表顶显示「新建行程」入口 */
  onCreate?: () => void
}

/**
 * @description 从完整行程名提取城市侧展示（去掉末尾「YYYY年M月」与多余分隔）
 */
function tripCity(name: string) {
  return (
    name
      .replace(/(\d{4}年\d{1,2}月)$/, '')
      .replace(/\|+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || name
  )
}

/**
 * @description 提取末尾「YYYY年M月」周期文案；无匹配则空
 */
function tripPeriod(name: string) {
  const match = /(\d{4}年\d{1,2}月)$/.exec(name.trim())
  return match?.[1] ?? ''
}

/**
 * @description 行程选择列表（居中 Modal）
 * @param props.trips 当前账本行程名
 * @param props.value 当前选中（高亮）
 * @param props.onSelect 点选回调
 * @param props.onCreate 可选新建入口
 */
export default function TripPickerSheet({
  open,
  trips,
  value = '',
  onClose,
  onSelect,
  onCreate,
}: TripPickerSheetProps) {
  return (
    <CenterModal open={open} title="选择行程" onClose={onClose} showFooter={false}>
      <div className="flex max-h-[55vh] flex-col">
        {onCreate ? (
          <div className="px-5 pb-3">
            <button
              type="button"
              className="min-h-11 w-full rounded-xl border border-[#4a5568]/25 bg-[#4a5568]/10 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
              onClick={onCreate}
            >
              + 新建行程
            </button>
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {trips.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm font-light text-[#787774]">还没有行程</p>
          ) : (
            <ul className="space-y-0.5">
              {trips.map((name) => {
                const selected = name === value
                const period = tripPeriod(name)
                return (
                  <li key={name}>
                    <button
                      type="button"
                      className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-4 text-left ${
                        selected ? 'bg-[#4a5568]/10' : 'hover:bg-[#faf6f0]'
                      }`}
                      onClick={() => onSelect(name)}
                    >
                      <span
                        className={`min-w-0 truncate text-base font-light ${
                          selected ? 'text-[#37352f]' : 'text-[#787774]'
                        }`}
                      >
                        {tripCity(name)}
                      </span>
                      {period ? (
                        <span className="shrink-0 text-xs font-light text-[#9ca3af]">{period}</span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-[#d4d4cf]/60">
          <button
            type="button"
            className="min-h-11 w-full text-base font-light text-[#787774]"
            onClick={onClose}
          >
            取消
          </button>
        </div>
      </div>
    </CenterModal>
  )
}
