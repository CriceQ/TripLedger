import { Capacitor } from '@capacitor/core'
import PocketBase from 'pocketbase'

export const CUSTOM_PB_URL_KEY = 'custom_pb_url'

/** Developer private hosts — open-source clients must not keep using these. */
const BLOCKED_POCKETBASE_HOSTS = new Set(['120.77.250.125'])

/** In-app link for first-run users (README Docker section). */
export const POCKETBASE_DOCKER_GUIDE_URL =
  'https://github.com/CriceQ/TripLedger#deploy-pocketbase-with-docker'

function createClient(baseUrl: string): PocketBase {
  const client = new PocketBase(baseUrl)
  // Settings / space switch fire overlapping list calls; keep them from aborting each other.
  client.autoCancellation(false)
  return client
}

export function getDefaultPocketBaseUrl(): string {
  return import.meta.env.VITE_POCKETBASE_URL?.trim() || 'http://127.0.0.1:8090'
}

/**
 * When the SPA is hosted by PocketBase (Docker pb_public), API is same-origin.
 * Also supports nginx prefix mounts like http://host/pb/ → API root http://host/pb.
 * Skip on native Capacitor shells and Vite dev server.
 */
export function getSameOriginPocketBaseUrl(): string | null {
  if (typeof window === 'undefined') return null
  if (Capacitor.isNativePlatform()) return null
  if (import.meta.env.DEV) return null
  const { protocol, host, pathname } = window.location
  if (!protocol.startsWith('http') || !host) return null
  const origin = `${protocol}//${host}`.replace(/\/+$/, '')
  // Production 120 nginx: /pb/ → PocketBase root; /tl/ → Docker preview
  if (pathname === '/pb' || pathname.startsWith('/pb/')) {
    return `${origin}/pb`
  }
  if (pathname === '/tl' || pathname.startsWith('/tl/')) {
    return `${origin}/tl`
  }
  return origin
}

export function getStoredPocketBaseUrl(): string | null {
  try {
    const raw = localStorage.getItem(CUSTOM_PB_URL_KEY)?.trim() ?? ''
    return raw || null
  } catch {
    return null
  }
}

/** Resolved URL: custom → same-origin (web) → build-time env default. */
export function getPocketBaseUrl(): string {
  return (
    getStoredPocketBaseUrl() ||
    getSameOriginPocketBaseUrl() ||
    getDefaultPocketBaseUrl()
  )
}

export function isUsingDefaultPocketBaseUrl(): boolean {
  if (getStoredPocketBaseUrl()) return false
  if (getSameOriginPocketBaseUrl()) return false
  return true
}

export function normalizePocketBaseUrl(raw: string): string {
  let value = raw.trim()
  if (!value) throw new Error('请输入服务器地址')
  if (!/^https?:\/\//i.test(value)) {
    value = `http://${value}`
  }
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new Error('服务器地址格式不正确')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('请使用 http:// 或 https:// 开头的地址')
  }
  if (!parsed.hostname) {
    throw new Error('服务器地址格式不正确')
  }
  return `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '')
}

/** Accept plain URL, JSON `{url|pb}`, or `tripledger://configure?url=`. */
export function parseServerConfigQrPayload(raw: string): string {
  const text = raw.trim()
  if (!text) throw new Error('未识别到服务器地址')

  if (text.startsWith('{')) {
    try {
      const data = JSON.parse(text) as { url?: unknown; pb?: unknown }
      const candidate = String(data.url ?? data.pb ?? '').trim()
      if (candidate) return normalizePocketBaseUrl(candidate)
    } catch {
      // fall through
    }
  }

  if (/^tripledger:/i.test(text)) {
    try {
      const normalized = text.replace(/^tripledger:/i, 'https:')
      const parsed = new URL(normalized)
      const candidate = parsed.searchParams.get('url')?.trim()
      if (candidate) return normalizePocketBaseUrl(candidate)
    } catch {
      // fall through
    }
  }

  return normalizePocketBaseUrl(text)
}

export function isBlockedDeveloperPocketBaseUrl(url: string): boolean {
  try {
    const normalized = normalizePocketBaseUrl(url)
    const host = new URL(normalized).hostname.toLowerCase()
    return BLOCKED_POCKETBASE_HOSTS.has(host)
  } catch {
    return false
  }
}

/**
 * Open-source gate for native APK: require a user-owned PocketBase URL.
 * Web hosted by Docker/PocketBase uses same-origin and skips this gate.
 */
export function needsForcedServerConfig(): boolean {
  if (getSameOriginPocketBaseUrl()) {
    const stored = getStoredPocketBaseUrl()
    return Boolean(stored && isBlockedDeveloperPocketBaseUrl(stored))
  }
  const stored = getStoredPocketBaseUrl()
  if (!stored) return true
  return isBlockedDeveloperPocketBaseUrl(stored)
}

/** Live binding — importers of `pb` always see the current client after update. */
export let pb = createClient(getPocketBaseUrl())

export function getCurrentPocketBaseUrl(): string {
  const fromClient = String(pb.baseUrl ?? '').trim().replace(/\/+$/, '')
  return fromClient || getPocketBaseUrl()
}

/**
 * Persist URL, clear auth (tokens are server-specific), rebuild PocketBase client.
 */
export function updatePocketBaseUrl(url: string): string {
  const next = normalizePocketBaseUrl(url)
  if (isBlockedDeveloperPocketBaseUrl(next)) {
    throw new Error('请配置您自己的 PocketBase 服务器，不能使用该地址')
  }
  try {
    localStorage.setItem(CUSTOM_PB_URL_KEY, next)
  } catch {
    // private mode / quota — still switch in-memory
  }
  try {
    pb.authStore.clear()
  } catch {
    // ignore
  }
  pb = createClient(next)
  return next
}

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
