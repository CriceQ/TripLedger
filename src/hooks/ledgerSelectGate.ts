/**
 * @file 账本多选模式取消闸门
 * @description
 * LedgerPage 进入多选时注册取消回调；App 的返回键 / 切 Tab 先调 tryCancel，
 * 避免「直接离开 Tab 却仍停在多选态」或误退出 App。
 */

/** 当前多选页注册的取消函数；非多选时为 null */
let cancelSelect: (() => void) | null = null

/**
 * @description 由 LedgerPage 在进入/退出多选时注册或清空
 * @param fn 取消多选的闭包；传 null 表示当前无多选
 */
export function registerLedgerSelectCancel(fn: (() => void) | null) {
  cancelSelect = fn
}

/**
 * @description 尝试取消多选（供 App 返回键优先消费）
 * @returns true 表示当时处于多选且已执行取消；false 表示无需处理
 */
export function tryCancelLedgerSelect(): boolean {
  if (!cancelSelect) return false
  cancelSelect()
  return true
}
