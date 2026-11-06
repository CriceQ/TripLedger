/**
 * @file 新手引导是否已看过（按设备持久化，退出登录不清除）
 */
const HAS_SEEN_ONBOARDING_KEY = 'has_seen_onboarding'

/**
 * @description 是否已完成或跳过新手引导。
 */
export function hasSeenOnboarding(): boolean {
  try {
    return localStorage.getItem(HAS_SEEN_ONBOARDING_KEY) === 'true'
  } catch {
    return false
  }
}

/**
 * @description 标记已看过引导；之后登录不再弹出。
 */
export function markOnboardingSeen(): void {
  try {
    localStorage.setItem(HAS_SEEN_ONBOARDING_KEY, 'true')
  } catch {
    /* ignore */
  }
}
