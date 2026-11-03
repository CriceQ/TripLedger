import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from 'react'
import type { SpaceInfo } from '../api/spaces'
import { displaySpaceLabel } from '../api/spaces'
import { pb } from '../api/pocketbase'

export type CurrentSpaceValue = {
  spaces: SpaceInfo[]
  currentSpaceId: string | null
  currentSpace: SpaceInfo | null
  currentSpaceLabel: string
  chooseSpace: (id: string) => void
  switchSpace: (id: string) => void
  onSpaceJoined: (space: SpaceInfo) => void | Promise<void>
  onLeaveSpace: (space: SpaceInfo) => void | Promise<void>
  onDissolveSpace: (space: SpaceInfo) => void | Promise<void>
  refreshSpaces: (preferredSpaceId?: string | null) => void | Promise<void>
}

const CurrentSpaceContext = createContext<CurrentSpaceValue | null>(null)

type ProviderProps = {
  spaces: SpaceInfo[]
  currentSpaceId: string | null
  chooseSpace: (id: string) => void
  switchSpace: (id: string) => void
  onSpaceJoined: (space: SpaceInfo) => void | Promise<void>
  onLeaveSpace: (space: SpaceInfo) => void | Promise<void>
  onDissolveSpace: (space: SpaceInfo) => void | Promise<void>
  refreshSpaces: (preferredSpaceId?: string | null) => void | Promise<void>
  children: ReactNode
}

export function CurrentSpaceProvider({
  spaces,
  currentSpaceId,
  chooseSpace,
  switchSpace,
  onSpaceJoined,
  onLeaveSpace,
  onDissolveSpace,
  refreshSpaces,
  children,
}: ProviderProps) {
  const value = useMemo<CurrentSpaceValue>(() => {
    const currentSpace =
      spaces.find((item) => item.id === currentSpaceId) ?? spaces[0] ?? null
    const userName = String(pb.authStore.record?.name ?? '').trim() || '我'
    const currentSpaceLabel = currentSpace
      ? displaySpaceLabel(currentSpace.name, userName)
      : '暂无账本'
    return {
      spaces,
      currentSpaceId: currentSpace?.id ?? currentSpaceId,
      currentSpace,
      currentSpaceLabel,
      chooseSpace,
      switchSpace,
      onSpaceJoined,
      onLeaveSpace,
      onDissolveSpace,
      refreshSpaces,
    }
  }, [
    spaces,
    currentSpaceId,
    chooseSpace,
    switchSpace,
    onSpaceJoined,
    onLeaveSpace,
    onDissolveSpace,
    refreshSpaces,
  ])

  return (
    <CurrentSpaceContext.Provider value={value}>{children}</CurrentSpaceContext.Provider>
  )
}

export function useCurrentSpace(): CurrentSpaceValue {
  const ctx = useContext(CurrentSpaceContext)
  if (!ctx) {
    throw new Error('useCurrentSpace must be used within CurrentSpaceProvider')
  }
  return ctx
}
