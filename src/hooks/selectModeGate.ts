/**
 * @file 列表多选取消闸门（账本 / 足迹 / 账单共用）
 * @description
 * 进入多选时注册取消回调；App 返回键 / 切 Tab 先调 tryCancel，
 * 避免「直接离开却仍停在多选态」或误退出 App。
 */

/** 当前多选页注册的取消函数；非多选时为 null */
let cancelSelect: (() => void) | null = null

/**
 * @description 由多选页在进入/退出时注册或清空
 */
export function registerSelectModeCancel(fn: (() => void) | null) {
  cancelSelect = fn
}

/**
 * @description 尝试取消多选（供 App 返回键优先消费）
 * @returns true 表示当时处于多选且已执行取消
 */
export function tryCancelSelectMode(): boolean {
  if (!cancelSelect) return false
  cancelSelect()
  return true
}

/** @deprecated 请用 registerSelectModeCancel；保留别名避免旧调用断裂 */
export const registerLedgerSelectCancel = registerSelectModeCancel

/** @deprecated 请用 tryCancelSelectMode */
export const tryCancelLedgerSelect = tryCancelSelectMode
