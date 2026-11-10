/**
 * @file 备份 Payload → JSON 文本（优先 Web Worker）
 */
import type { BackupPayload } from '@/utils/backup/types'

/**
 * @description 在 Worker 中紧凑 stringify；Worker 不可用时回落主线程。
 */
export function stringifyBackupPayload(
  payload: BackupPayload,
): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const worker = new Worker(
        new URL('./stringifyBackup.worker.ts', import.meta.url),
        { type: 'module' },
      )
      const timer = window.setTimeout(() => {
        worker.terminate()
        // 超时回落主线程，避免一直挂起
        try {
          resolve(JSON.stringify(payload))
        } catch (error) {
          reject(error instanceof Error ? error : new Error('序列化失败'))
        }
      }, 20_000)

      worker.onmessage = (event: MessageEvent<{ type: string; text?: string; message?: string }>) => {
        window.clearTimeout(timer)
        worker.terminate()
        if (event.data?.type === 'ok' && typeof event.data.text === 'string') {
          resolve(event.data.text)
          return
        }
        reject(new Error(event.data?.message || '序列化失败'))
      }
      worker.onerror = () => {
        window.clearTimeout(timer)
        worker.terminate()
        try {
          resolve(JSON.stringify(payload))
        } catch (error) {
          reject(error instanceof Error ? error : new Error('序列化失败'))
        }
      }
      worker.postMessage({ type: 'stringify', payload })
    } catch {
      // 环境不支持 Worker：主线程紧凑序列化
      try {
        resolve(JSON.stringify(payload))
      } catch (error) {
        reject(error instanceof Error ? error : new Error('序列化失败'))
      }
    }
  })
}
