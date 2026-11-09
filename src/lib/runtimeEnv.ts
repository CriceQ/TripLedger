/**
 * @file 运行环境检测（原生 / PC 网页 / 移动端浏览器）
 * @description
 * 移动端浏览器默认展示下载引导页；用户可点「仍要体验网页版」写入 sessionStorage 放行。
 * PocketBase `/_/` 由服务端单独提供，不走本 SPA，不受此逻辑影响。
 */
import { Capacitor } from '@capacitor/core'

const FORCE_WEB_KEY = 'shilv_force_mobile_web'

/** 是否 Capacitor 原生壳 */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform()
}

/**
 * @description 粗判移动端浏览器（UA）。不含桌面 Chrome 的 Device 模式精细区分。
 */
export function isMobileBrowserUa(ua = navigator.userAgent): boolean {
  return /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    ua,
  )
}

/** 本会话是否已选择继续用网页版 */
export function isMobileWebForced(): boolean {
  try {
    return sessionStorage.getItem(FORCE_WEB_KEY) === '1'
  } catch {
    return false
  }
}

/** 放行本会话的移动端网页体验 */
export function forceMobileWebSession(): void {
  try {
    sessionStorage.setItem(FORCE_WEB_KEY, '1')
  } catch {
    // 隐私模式可能禁 storage，调用方仍可直接切状态
  }
}

/**
 * @description 是否应展示移动端下载落地页（原生 / PC / 已强制网页 → false）
 */
export function shouldShowMobileWebLanding(): boolean {
  if (isNativeApp()) return false
  if (isMobileWebForced()) return false
  return isMobileBrowserUa()
}
