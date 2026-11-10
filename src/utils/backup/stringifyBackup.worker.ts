/**
 * @file 备份 JSON 序列化 Worker
 * @description 把 stringify 挪出主线程，避免 1 万条时 UI 卡死。
 */

type StringifyRequest = {
  type: 'stringify'
  payload: unknown
}

type StringifyResponse = {
  type: 'ok' | 'error'
  text?: string
  message?: string
}

const ctx: Worker = self as unknown as Worker

ctx.onmessage = (event: MessageEvent<StringifyRequest>) => {
  const data = event.data
  if (!data || data.type !== 'stringify') return
  try {
    // 紧凑序列化：一次完成，禁止 pretty-print
    const text = JSON.stringify(data.payload)
    const response: StringifyResponse = { type: 'ok', text }
    ctx.postMessage(response)
  } catch (error) {
    const response: StringifyResponse = {
      type: 'error',
      message: error instanceof Error ? error.message : '序列化失败',
    }
    ctx.postMessage(response)
  }
}
