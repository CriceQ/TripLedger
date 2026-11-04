/**
 * @file 原生扫码层取消闸门
 * @description
 * ScannerOverlay 挂载时注册取消；App 返回键应先关扫码再做其它导航，
 * 否则相机预览与透明背景可能残留。
 */

/** 当前扫码层注册的取消函数 */
let cancelScan: (() => void) | null = null

/**
 * @description 由 ScannerOverlay 在启停时注册或清空
 * @param fn 停止扫码并回调 onCancel 的闭包
 */
export function registerScanOverlayCancel(fn: (() => void) | null) {
  cancelScan = fn
}

/**
 * @description 尝试关闭扫码层
 * @returns true 表示扫码曾打开且已取消
 */
export function tryCancelScanOverlay(): boolean {
  if (!cancelScan) return false
  cancelScan()
  return true
}
