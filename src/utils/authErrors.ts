/**
 * @file 登录 / 注册认证错误归类
 * @description
 * 把 PocketBase / 网络异常收成状态码、文案和小写 JSON，供登录页分支匹配并译成中文 toast。
 */

/**
 * @description
 * 认证用邮箱规范化：trim + 小写。
 * 邮箱本地部分虽可大小写敏感，但主流邮箱与产品预期均不区分；
 * 不规范化会导致 Pencil@x 与 pencil@x 变成两个账号。
 */
export function normalizeAuthEmail(email: string): string {
  return String(email ?? '').trim().toLowerCase()
}

/**
 * @description 把 PocketBase / 网络异常收成状态码、文案和小写 JSON，供后续分支匹配。
 * @param error 未知异常，可能不是 Error 对象
 * @returns status 可能缺失（断网）；message 已 trim；blob 为 response 或 message 的小写序列化
 */
export function getAuthErrorParts(error: unknown): {
  status?: number
  message: string
  blob: string
} {
  // 非对象无法拆字段：空值兜底成通用「操作失败」，blob 留空以便后续 includes 为 false
  if (!error || typeof error !== 'object') {
    return { message: '操作失败', blob: '' }
  }
  const err = error as {
    message?: string
    status?: number
    response?: { message?: string; data?: Record<string, { message?: string; code?: string }> }
  }
  // 响应文案优先，否则 Error.message；都没有则空串，避免 undefined 进入 includes
  const message = String(err.response?.message || err.message || '').trim()
  // 没有 response 时退回 message，再没有则空串，保证 stringify 得到可检索文本
  const blob = JSON.stringify(err.response ?? err.message ?? '').toLowerCase()
  return { status: err.status, message, blob }
}

/**
 * @description
 * 只认明确的未验证 / auth rule 文案，绝不把笼统的 Failed to authenticate 当成未验证。
 * 命中：verified = true、only verified、verified 且 auth rule、email not verified、not verified。
 * Explicit unverified / auth-rule messages only — never generic Failed to authenticate.
 */
export function isUnverifiedAuthError(error: unknown): boolean {
  const { blob } = getAuthErrorParts(error)
  return (
    blob.includes('verified = true') ||
    blob.includes('only verified') ||
    (blob.includes('verified') && blob.includes('auth rule')) ||
    blob.includes('email not verified') ||
    blob.includes('not verified')
  )
}

/**
 * @description 400 且文案为 Failed to authenticate（含句号，或 blob 内嵌）时，视为账号或密码错误。
 */
export function isFailedAuthenticate(error: unknown): boolean {
  const { status, message, blob } = getAuthErrorParts(error)
  return (
    status === 400 &&
    (message.toLowerCase() === 'failed to authenticate.' ||
      message.toLowerCase() === 'failed to authenticate' ||
      blob.includes('failed to authenticate'))
  )
}

/**
 * @description 把认证异常译成给用户看的中文。无 status 视为连不上服务器。
 * @param mode 注册侧重「邮箱已注册」；登录侧重未验证与鉴权失败
 * @returns 可直接 toast 的短句；字段级 message 用中文分号拼接
 */
export function formatAuthError(error: unknown, mode: 'login' | 'register'): string {
  const { status, message, blob } = getAuthErrorParts(error)
  // 没有 HTTP status：多半是断网或 PocketBase 客户端没发出去
  if (!status) return '无法连接服务器，请检查网络后重试'

  if (mode === 'register' && blob.includes('email')) {
    return '该邮箱已被注册'
  }
  if (mode === 'login' && isUnverifiedAuthError(error)) {
    return '请先完成邮箱验证后再登录'
  }
  if (mode === 'login' && isFailedAuthenticate(error)) {
    return '账号不存在或密码错误'
  }

  const err = error as {
    response?: { message?: string; data?: Record<string, { message?: string }> }
  }
  // 字段错误优先；没有则响应 message、本地 message，最后兜底「操作失败」
  const field = err.response?.data
    ? Object.values(err.response.data)
        .map((item) => item?.message)
        .filter(Boolean)
        .join('；')
    : ''
  return field || err.response?.message || message || '操作失败'
}

/**
 * @description 注册失败是否因为邮箱字段冲突。只看序列化后的小写文本是否含 email。
 * 非对象异常同样 stringify，避免漏掉字符串型错误。
 */
export function isEmailAlreadyRegistered(error: unknown): boolean {
  const blob = JSON.stringify(
    error && typeof error === 'object'
      ? ((error as { response?: unknown; message?: unknown }).response ??
          (error as { message?: unknown }).message ??
          error)
      : error,
  ).toLowerCase()
  return blob.includes('email')
}
