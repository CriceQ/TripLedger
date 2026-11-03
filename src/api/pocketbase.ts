import PocketBase from 'pocketbase'

const url = import.meta.env.VITE_POCKETBASE_URL?.trim() || 'http://127.0.0.1:8090'

export const pb = new PocketBase(url)
// Settings / space switch fire overlapping list calls; keep them from aborting each other.
pb.autoCancellation(false)

export function isRequestAborted(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  if ((error as { isAbort?: boolean }).isAbort) return true
  const message = String(
    (error as { message?: string }).message ?? error,
  ).toLowerCase()
  return (
    message.includes('autocancel') ||
    message.includes('auto-cancel') ||
    message.includes('aborted') ||
    message.includes('abort')
  )
}

export async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label = '请求超时',
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(label)), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}
