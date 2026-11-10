/**
 * @file 删除账本 · 前端模拟进度
 * @description
 * PocketBase 级联删除无真实进度；按总数缩放步进，约 1.2s 爬到 ~95%，
 * API 成功后再由调用方拉满。
 */

/** @description 等待指定毫秒 */
export function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

/** 希望爬到封顶大约花费的毫秒数 */
const TARGET_CLIMB_MS = 1200

type StartArgs = {
  total: number
  /** 每次跳动回调（已累计数量） */
  onTick: (current: number) => void
  /** 封顶比例，默认 0.95 */
  capRatio?: number
  /** 跳动间隔 ms，默认 30 */
  intervalMs?: number
}

/**
 * @description 开启模拟进度定时器；返回清理函数（须在收尾时调用）。
 */
export function startSimulatedDeleteProgress({
  total,
  onTick,
  capRatio = 0.95,
  intervalMs = 30,
}: StartArgs): () => void {
  const safeTotal = Math.max(1, Math.floor(total))
  const cap = Math.max(1, Math.floor(safeTotal * capRatio))
  // 按总数缩放：无论 20 笔还是 2000 笔，大约都在 TARGET_CLIMB_MS 内爬到封顶
  const ticks = Math.max(1, Math.floor(TARGET_CLIMB_MS / intervalMs))
  const baseStep = Math.max(1, Math.ceil(cap / ticks))
  let current = 0
  onTick(0)

  const timerId = window.setInterval(() => {
    if (current >= cap) return
    // 在 baseStep 附近随机抖动，保持「刷刷刷」而不至于匀速发呆
    const jitter = Math.floor(Math.random() * Math.max(1, Math.ceil(baseStep * 0.6)))
    const step = baseStep + jitter
    current = Math.min(cap, current + step)
    onTick(current)
  }, intervalMs)

  return () => {
    window.clearInterval(timerId)
  }
}

/**
 * @description 删除仪式最短展示时长：笔数越多略长，封顶 1.4s。
 */
export function deleteCeremonyMinMs(total: number): number {
  if (total >= 80) return 1400
  if (total >= 20) return 1000
  return 600
}
