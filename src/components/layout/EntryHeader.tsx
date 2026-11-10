import TripPills from '@/components/business/trip/TripPills'
import { CurrentSpaceHint } from '@/components/layout/CurrentSpaceHint'

/**
 * 记一笔页头：账本名、同步状态、标题，以及行程胶囊或「正在编辑」提示。
 */
export function EntryHeader({
  trips,
  currentTrip,
  editingLabel,
  syncing,
  onSelectTrip,
  onCreateTrip,
  dailyMode = false,
}: {
  trips: string[]
  currentTrip: string | null
  editingLabel?: string
  syncing?: boolean
  onSelectTrip: (name: string) => void
  onCreateTrip: (name: string, budget?: number | null) => void
  /** 日常账本：月份胶囊、无新建 */
  dailyMode?: boolean
}) {
  return (
    <header className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <CurrentSpaceHint />
        {syncing ? (
          <p className="shrink-0 text-[10px] font-light text-mute-warm-soft">账单同步中</p>
        ) : null}
      </div>
      <h1 className="font-sans text-3xl font-light tracking-wide text-ink">
        拾旅
      </h1>
      {editingLabel ? (
        <p className="text-sm font-light text-mute-soft">编辑 · {editingLabel}</p>
      ) : dailyMode ? (
        // 日常账本：无行程胶囊，记账挂到隐藏占位行程
        null
      ) : (
        <TripPills
          trips={trips}
          value={currentTrip}
          onChange={onSelectTrip}
          onCreateTrip={onCreateTrip}
        />
      )}
    </header>
  )
}
