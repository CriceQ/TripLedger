/**
 * @file 全局按键震动偏好
 * @description 读写 localStorage `haptics_enabled`；默认开启。
 */
import { useCallback, useState } from 'react'
import { loadHapticsEnabled, saveHapticsEnabled } from '@/lib/storage'

/**
 * @description 设置页等需要受控开关时使用；实际震动入口仍读 storage 闸门。
 */
export function useHapticsEnabled() {
  const [isHapticsEnabled, setIsHapticsEnabled] = useState(loadHapticsEnabled)

  const setHapticsEnabled = useCallback((enabled: boolean) => {
    setIsHapticsEnabled(enabled)
    saveHapticsEnabled(enabled)
  }, [])

  return {
    isHapticsEnabled,
    setHapticsEnabled,
  }
}
