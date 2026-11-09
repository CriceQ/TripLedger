/**
 * @file 当前账本 Context
 * @description
 * 状态真正存在 App；本模块只做 Provider 聚合与派生字段，
 * 避免 LedgerPage / 记账页层层透传 switchSpace、refreshSpaces 等回调。
 * currentSpaceLabel：有自定义名用库内 name；空/未命名按群主关系推导。
 */
import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from 'react'
import { pb } from '@/api/pocketbase'
import type { SpaceInfo } from '@/api/spaces'
import { ledgerDisplayTitle } from '@/components/business/ledger/types'

/** Context 对外形状：列表 + 当前项 + App 注入的切换/加入/离开/解散/刷新 */
export type CurrentSpaceValue = {
  spaces: SpaceInfo[]
  currentSpaceId: string | null
  currentSpace: SpaceInfo | null
  /** 展示用标题：自定义名或按群主推导；无账本为「暂无账本」 */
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

/**
 * @description 注入当前账本上下文；用 useMemo 避免无关渲染时重建 value 引用
 * @param props.spaces App 持有的账本列表
 * @param props.currentSpaceId 选中 id；若不在列表中则回落 spaces[0]
 */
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
    // id 失效（解散后）时回落第一本，保证记账页总有可用 space
    const currentSpace =
      spaces.find((item) => item.id === currentSpaceId) ?? spaces[0] ?? null
    const selfUserId = String(pb.authStore.record?.id ?? '')
    const currentSpaceLabel = currentSpace
      ? ledgerDisplayTitle(currentSpace, selfUserId)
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

/**
 * @description 读取当前账本上下文；在 Provider 外使用会抛错，便于尽早发现挂载错误
 * @returns CurrentSpaceValue
 */
export function useCurrentSpace(): CurrentSpaceValue {
  const ctx = useContext(CurrentSpaceContext)
  if (!ctx) {
    throw new Error('useCurrentSpace must be used within CurrentSpaceProvider')
  }
  return ctx
}
