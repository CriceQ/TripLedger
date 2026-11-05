/**
 * @file 测试版 / 正式版通道识别
 * @description
 * - Vite DEV / VITE_APP_CHANNEL=dev → 测试通道
 * - 原生：applicationId 以 `.debug` 结尾，或桌面名含「Dev」→ 测试通道
 * 正式版 release 包绝不命中。
 */
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'

/**
 * @description 同步快速判断（Web / 构建期注入）；原生包名需再走 resolveIsDevChannel
 */
export function isDevChannelHint(): boolean {
  if (import.meta.env.DEV) return true
  if (String(import.meta.env.VITE_APP_CHANNEL ?? '').trim().toLowerCase() === 'dev') {
    return true
  }
  return false
}

/**
 * @description 异步确认是否测试通道（含原生 applicationId / 应用名）
 */
export async function resolveIsDevChannel(): Promise<boolean> {
  if (isDevChannelHint()) return true
  if (!Capacitor.isNativePlatform()) return false
  try {
    const info = await CapApp.getInfo()
    const id = String(info.id ?? '')
    const name = String(info.name ?? '')
    // id：真实包名应带 .debug；name：debug 资源覆盖为「拾旅 Dev」
    if (id.endsWith('.debug') || id.includes('.debug.')) return true
    if (/dev/i.test(name) || name.includes('测试')) return true
    return false
  } catch {
    return false
  }
}
