/**
 * @file PocketBase 客户端与服务器地址解析
 * @description
 * 统一管理 PB 连接地址：自定义 localStorage → Web 同源 → 构建期环境变量。
 * 切换服务器时必须清空 authStore，因为 JWT 与具体实例绑定，不能跨服复用。
 */
import { Capacitor } from '@capacitor/core'
import PocketBase from 'pocketbase'

/** localStorage 键：用户扫码/手动配置的 PocketBase 根地址 */
export const CUSTOM_PB_URL_KEY = 'custom_pb_url'

/**
 * @description 首次配置引导文案里的 Docker 部署文档链接（指向 README 锚点）
 */
export const POCKETBASE_DOCKER_GUIDE_URL =
  'https://github.com/CriceQ/TripLedger#deploy-pocketbase-with-docker'

/**
 * @description 创建 PB SDK 实例；关闭 autoCancellation，避免设置页与账本切换并发 list 互相 abort
 * @param baseUrl PocketBase 根 URL（已规范化、无尾斜杠亦可）
 * @returns PocketBase 客户端
 */
function createClient(baseUrl: string): PocketBase {
  const client = new PocketBase(baseUrl)
  // 设置页 / 账本切换会并发打多个 list；默认 autoCancellation 会把先发的请求取消掉导致假失败
  client.autoCancellation(false)
  return client
}

/**
 * @description 构建期默认地址（仅作 fallback；正式 APK 应走扫码配置）
 * @returns 环境变量 VITE_POCKETBASE_URL，缺省为本机 8090
 */
export function getDefaultPocketBaseUrl(): string {
  return import.meta.env.VITE_POCKETBASE_URL?.trim() || 'http://127.0.0.1:8090'
}

/**
 * @description
 * Web 生产环境若由 PocketBase（Docker pb_public）或 nginx `/pb` 反代托管 SPA，则 API 与页面同源，
 * 无需再配 custom_pb_url。原生 Capacitor / Vite 开发服不走此逻辑。
 * @returns 同源 API 根地址；不适用时返回 null
 */
export function getSameOriginPocketBaseUrl(): string | null {
  if (typeof window === 'undefined') return null
  // 原生壳必须显式配置服务器，不能假设与打包资源同源
  if (Capacitor.isNativePlatform()) return null
  // 开发服前后端端口分离，同源推断会指错
  if (import.meta.env.DEV) return null
  const { protocol, host, pathname } = window.location
  if (!protocol.startsWith('http') || !host) return null
  const origin = `${protocol}//${host}`.replace(/\/+$/, '')
  // 生产 nginx：/pb/ → PocketBase 根；pathname 带此前缀时 API 也要挂在 /pb
  if (pathname === '/pb' || pathname.startsWith('/pb/')) {
    return `${origin}/pb`
  }
  return origin
}

/**
 * @description 读取用户已保存的自定义 PB 地址
 * @returns 非空 URL，或 null（含 localStorage 不可用时的兜底）
 */
export function getStoredPocketBaseUrl(): string | null {
  try {
    const raw = localStorage.getItem(CUSTOM_PB_URL_KEY)?.trim() ?? ''
    return raw || null
  } catch {
    // 隐私模式 / 存储禁用：视为未配置，走后续 fallback
    return null
  }
}

/**
 * @description 解析最终使用的 PB URL：自定义 → Web 同源 → 构建默认值
 * @returns 当前应连接的 PocketBase 根地址
 */
export function getPocketBaseUrl(): string {
  return (
    getStoredPocketBaseUrl() ||
    getSameOriginPocketBaseUrl() ||
    getDefaultPocketBaseUrl()
  )
}

/**
 * @description 是否仍在使用「未手动配置」的默认链路（用于 UI 提示）
 * @returns true 表示既无自定义也无同源推断，仍落在构建默认值
 */
export function isUsingDefaultPocketBaseUrl(): boolean {
  if (getStoredPocketBaseUrl()) return false
  if (getSameOriginPocketBaseUrl()) return false
  return true
}

/**
 * @description
 * 对比用规范化：去首尾空格、去末尾 `/`、协议与 host 小写。
 * 不做缺省补 `http://`，避免把「缺协议」误判成合法同址。
 * @param raw 原始地址
 * @returns 可比较的规范串
 * @throws 空串或无法解析时抛出中文错误
 */
export function canonicalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '')
  if (!trimmed) throw new Error('请输入服务器地址')
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('服务器地址格式不正确')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('请使用 http:// 或 https:// 开头的地址')
  }
  if (!parsed.hostname) {
    throw new Error('服务器地址格式不正确')
  }
  const protocol = parsed.protocol.toLowerCase()
  const host = parsed.host.toLowerCase()
  const path = parsed.pathname.replace(/\/+$/, '')
  return `${protocol}//${host}${path === '/' ? '' : path}`
}

/**
 * @description 规范化用户输入的服务器地址（补协议、校验 URL、去掉尾斜杠）
 * @param raw 用户粘贴或扫码得到的原始字符串
 * @returns 规范化后的 http(s) 根地址
 * @throws 空串、非法协议或无法解析时抛出中文错误
 */
export function normalizePocketBaseUrl(raw: string): string {
  let value = raw.trim()
  if (!value) throw new Error('请输入服务器地址')
  // 允许用户省略协议，默认按 http（局域网 IP 常见）
  if (!/^https?:\/\//i.test(value)) {
    value = `http://${value}`
  }
  return canonicalizeServerUrl(value)
}

/**
 * @description
 * 解析扫码配置载荷：支持纯 URL、JSON `{url|pb}`、或 `tripledger://configure?url=`。
 * 多种格式是为了兼容旧版 connect 页与手动分享的 JSON。
 * @param raw 扫码/粘贴原文
 * @returns 规范化后的 PB 地址
 */
export function parseServerConfigQrPayload(raw: string): string {
  const text = raw.trim()
  if (!text) throw new Error('未识别到服务器地址')

  if (text.startsWith('{')) {
    try {
      const data = JSON.parse(text) as { url?: unknown; pb?: unknown }
      const candidate = String(data.url ?? data.pb ?? '').trim()
      if (candidate) return normalizePocketBaseUrl(candidate)
    } catch {
      // JSON 残缺时不当硬失败，继续尝试其它解析路径
    }
  }

  if (/^tripledger:/i.test(text)) {
    try {
      // URL 构造器不认自定义 scheme，先伪装成 https 再读 query
      const normalized = text.replace(/^tripledger:/i, 'https:')
      const parsed = new URL(normalized)
      const candidate = parsed.searchParams.get('url')?.trim()
      if (candidate) return normalizePocketBaseUrl(candidate)
    } catch {
      // deep link 解析失败则回落为普通 URL 规范化
    }
  }

  return normalizePocketBaseUrl(text)
}

/**
 * @description 历史遗留：曾用于拦截开发机地址；现已禁用，保留导出以免调用方断裂
 * @param _url 任意 URL（未使用）
 * @returns 恒为 false
 */
export function isBlockedDeveloperPocketBaseUrl(_url: string): boolean {
  return false
}

/**
 * @description
 * 原生 APK 首次启动强制要求配置服务器；Web 同源托管则可跳过。
 * @returns true 表示应弹出强制配置 Modal
 */
export function needsForcedServerConfig(): boolean {
  if (getSameOriginPocketBaseUrl()) return false
  return !getStoredPocketBaseUrl()
}

/**
 * 模块级可变客户端。
 * 用 `export let` 是为了 `updatePocketBaseUrl` 重建后，所有 `import { pb }` 仍指向新实例。
 */
export let pb = createClient(getPocketBaseUrl())

/**
 * @description 读取当前客户端实际 baseUrl（优先 SDK，失败再走解析链）
 * @returns 当前 PB 根地址
 */
export function getCurrentPocketBaseUrl(): string {
  const fromClient = String(pb.baseUrl ?? '').trim().replace(/\/+$/, '')
  return fromClient || getPocketBaseUrl()
}

/**
 * @description
 * 持久化新地址、清空本机 auth（token 不可跨服）、重建客户端，并广播事件让 UI 重绑。
 * @param url 用户输入的新服务器地址
 * @returns 规范化后写入的地址
 */
export function updatePocketBaseUrl(url: string): string {
  const next = normalizePocketBaseUrl(url)
  try {
    localStorage.setItem(CUSTOM_PB_URL_KEY, next)
  } catch {
    // 隐私模式 / 配额满：仍切换内存客户端，下次冷启动可能丢配置
  }
  try {
    pb.authStore.clear()
  } catch {
    // authStore 异常时仍继续换客户端，避免卡死在旧地址
  }
  pb = createClient(next)
  try {
    // 通知 App / Settings 等监听方丢弃旧订阅并刷新
    window.dispatchEvent(new CustomEvent('shilv-pb-client-changed'))
  } catch {
    // SSR / 非 DOM 环境忽略
  }
  return next
}

/**
 * @description 确认换服：写入新地址后校验强制配置闸仍未通过则回滚式报错提示
 * @param url 用户确认的原始输入（可含尾斜杠）
 * @returns 规范化后的地址
 * @throws 换服后仍落在被屏蔽/未配置态时抛出
 */
export function commitPocketBaseUrlChange(url: string): string {
  const next = updatePocketBaseUrl(url)
  if (needsForcedServerConfig()) {
    throw new Error('请配置您自己的 PocketBase 服务器地址')
  }
  return next
}

/**
 * @description 判断错误是否为请求被取消（PB autoCancel / Abort），调用方应静默忽略而非 Toast
 * @param error 捕获到的未知错误
 * @returns true 表示可忽略的 abort
 */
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

/**
 * @description 给任意 Promise 加超时，防止移动端弱网一直挂起 loading
 * @param promise 原始异步操作（通常是 PB 请求）
 * @param ms 超时毫秒数
 * @param label 超时错误文案
 * @returns 与原 Promise 相同的结果
 * @throws 超时或原 Promise 拒绝
 */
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
    // 无论成败都清定时器，避免泄漏与误触发
    if (timer) clearTimeout(timer)
  }
}
