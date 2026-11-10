/**
 * @file 有限并发池
 * @description 大批量 API 写入时避免 Promise.all 打满连接导致 PB「Something went wrong」。
 */

/**
 * @description 按固定并发度映射异步任务，保持结果顺序与输入一致。
 */
export async function mapPool<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const concurrency = Math.max(1, Math.min(limit, items.length || 1))
  const results = new Array<R>(items.length)
  let nextIndex = 0

  async function runWorker() {
    while (nextIndex < items.length) {
      const index = nextIndex
      nextIndex += 1
      results[index] = await worker(items[index], index)
    }
  }

  await Promise.all(
    Array.from({ length: concurrency }, () => runWorker()),
  )
  return results
}
