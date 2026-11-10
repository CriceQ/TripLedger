/**
 * @file 轻触感反馈：受全局开关约束；优先 Capacitor Haptics，Web 回退 Vibration
 */
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { loadHapticsEnabled } from '@/lib/storage'

/**
 * @description 极轻按键触感；开关关闭或失败时静默跳过，不影响输入
 */
export async function lightImpact(): Promise<void> {
  if (!loadHapticsEnabled()) return
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.impact({ style: ImpactStyle.Light })
      return
    }
    navigator.vibrate?.(10)
  } catch {
    try {
      navigator.vibrate?.(10)
    } catch {
      // ignore
    }
  }
}

/**
 * @description 稍重触感：长按清空等「已确认」操作；开关关闭时静默跳过
 */
export async function mediumImpact(): Promise<void> {
  if (!loadHapticsEnabled()) return
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.impact({ style: ImpactStyle.Medium })
      return
    }
    navigator.vibrate?.(24)
  } catch {
    try {
      navigator.vibrate?.(24)
    } catch {
      // ignore
    }
  }
}
