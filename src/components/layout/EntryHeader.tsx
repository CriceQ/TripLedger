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
}: {
  trips: string[]
  currentTrip: string | null
  editingLabel?: string
  syncing?: boolean
  onSelectTrip: (name: string) => void
  onCreateTrip: (name: string, budget?: number | null) => void
}) {
  return (
    <header className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <CurrentSpaceHint />
        {syncing ? (
          <p className="shrink-0 text-[10px] font-light text-[#c4c4c0]">账单同步中</p>
        ) : null}
      </div>
      <h1 className="font-sans text-3xl font-light tracking-wide text-[#4a5568]">
        拾旅
      </h1>
      {editingLabel ? (
        <p className="text-sm font-light text-[#9ca3af]">编辑 · {editingLabel}</p>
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
