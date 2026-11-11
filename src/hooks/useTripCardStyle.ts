/**
 * @file 足迹卡片样式偏好
 * @description
 * 设置页切换后，足迹列表订阅方立刻重渲染（localStorage + useSyncExternalStore，
 * 与币种显示偏好同一套全局状态模式）。
 */
import { useSyncExternalStore } from 'react'
import {
  loadTripCardStyle,
  subscribeTripCardStyle,
  type TripCardStyle,
} from '@/lib/storage'

/**
 * @description 当前足迹卡片样式：`stamp` 邮票风 / `postcard` 明信片风。
 */
export function useTripCardStyle(): TripCardStyle {
  return useSyncExternalStore(
    subscribeTripCardStyle,
    loadTripCardStyle,
    () => 'stamp' as TripCardStyle,
  )
}
