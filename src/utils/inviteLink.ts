/**
 * @file 账本邀请分享链接与邀请码解析
 * @description 生成 join 链接；从链接 / 扫码原文提取 6 位码；未登录时暂存 localStorage。
 */

/** localStorage：未登录时点开邀请链接，登录后继续确认加入 */
export const PENDING_INVITE_CODE_KEY = 'shilv.pendingInviteCode'

/**
 * @description 分享用站点根地址（无尾斜杠）
 * 优先 VITE_APP_ORIGIN；否则用当前页面 origin（Web / 同源部署）。
 */
export function resolveInviteShareOrigin(): string {
  const fromEnv = String(import.meta.env.VITE_APP_ORIGIN ?? '')
    .trim()
    .replace(/\/+$/, '')
  if (fromEnv) return fromEnv
  try {
    return window.location.origin.replace(/\/+$/, '')
  } catch {
    return ''
  }
}

/**
 * @description 把 6 位邀请码拼成分享链接：`{origin}/join?code=123456`
 */
export function buildInviteJoinUrl(code: string): string {
  const trimmed = code.trim()
  const origin = resolveInviteShareOrigin()
  if (!trimmed || !origin) return ''
  return `${origin}/join?code=${encodeURIComponent(trimmed)}`
}

/**
 * @description 校验并规范化为 6 位数字邀请码；非法则 null
 */
export function normalizeInviteCode(raw: string): string | null {
  const digits = String(raw ?? '')
    .trim()
    .replace(/\D/g, '')
  if (digits.length !== 6) return null
  return digits
}

/**
 * @description 从纯码或含 `?code=` / `#code=` 的链接中提取 6 位邀请码
 * @param payload 扫码原文、粘贴链接或 URL
 */
export function parseInviteCodeFromPayload(payload: string): string | null {
  const raw = String(payload ?? '').trim()
  if (!raw) return null

  const asCode = normalizeInviteCode(raw)
  if (asCode) return asCode

  try {
    const url = new URL(raw)
    const fromQuery =
      normalizeInviteCode(url.searchParams.get('code') ?? '') ||
      normalizeInviteCode(url.searchParams.get('invite') ?? '') ||
      normalizeInviteCode(url.searchParams.get('inviteCode') ?? '')
    if (fromQuery) return fromQuery

    if (url.hash) {
      const hash = url.hash.replace(/^#/, '')
      const hashParams = new URLSearchParams(
        hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : hash,
      )
      const fromHash =
        normalizeInviteCode(hashParams.get('code') ?? '') ||
        normalizeInviteCode(hashParams.get('invite') ?? '')
      if (fromHash) return fromHash
    }
  } catch {
    // 不是合法 URL：再从文本里抠 ?code=123456
  }

  const match = raw.match(/[?&#](?:code|invite|inviteCode)=(\d{6})\b/i)
  if (match) return match[1]

  return null
}

/**
 * @description 读取当前页面 URL 上的邀请码（不清理）
 */
export function readInviteCodeFromLocation(): string | null {
  try {
    return parseInviteCodeFromPayload(window.location.href)
  } catch {
    return null
  }
}

/**
 * @description 去掉 URL 上的 code / invite 参数，保留 history.state（不打断返回键栈）
 */
export function clearInviteCodeFromUrl() {
  try {
    const url = new URL(window.location.href)
    let changed = false
    for (const key of ['code', 'invite', 'inviteCode']) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key)
        changed = true
      }
    }
    if (!changed) return
    const next = `${url.pathname}${url.search}${url.hash}`
    window.history.replaceState(window.history.state, '', next)
  } catch {
    // ignore
  }
}

/**
 * @description 读出并清除 URL 上的邀请码（有则返回）
 */
export function consumeInviteCodeFromUrl(): string | null {
  const code = readInviteCodeFromLocation()
  if (code) clearInviteCodeFromUrl()
  return code
}

export function savePendingInviteCode(code: string) {
  const normalized = normalizeInviteCode(code)
  if (!normalized) return
  try {
    localStorage.setItem(PENDING_INVITE_CODE_KEY, normalized)
  } catch {
    // 隐私模式等写失败时忽略，登录后无法续接
  }
}

/** @description 只读暂存邀请码，不清除 */
export function peekPendingInviteCode(): string | null {
  try {
    return normalizeInviteCode(localStorage.getItem(PENDING_INVITE_CODE_KEY) ?? '')
  } catch {
    return null
  }
}

/** @description 取出并清除暂存邀请码 */
export function takePendingInviteCode(): string | null {
  const code = peekPendingInviteCode()
  try {
    localStorage.removeItem(PENDING_INVITE_CODE_KEY)
  } catch {
    // ignore
  }
  return code
}
