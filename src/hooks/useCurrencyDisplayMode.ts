/**
 * @file 币种显示偏好 hook
 * @description 设置页改偏好后，列表/汇总/结算等订阅方立刻重渲染。
 */
import { useSyncExternalStore } from 'react'
import {
  loadCurrencyDisplayMode,
  subscribeCurrencyDisplayMode,
  type CurrencyDisplayMode,
} from '@/lib/storage'

/**
 * @description 当前币种显示模式；与 localStorage 同步，跨组件实时响应。
 */
export function useCurrencyDisplayMode(): CurrencyDisplayMode {
  return useSyncExternalStore(
    subscribeCurrencyDisplayMode,
    loadCurrencyDisplayMode,
    () => 'code' as CurrencyDisplayMode,
  )
}
