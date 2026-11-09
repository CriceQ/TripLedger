/**
 * @file 客户端 ↔ 服务端产品版本握手
 * @description
 * 拉取静态 /server_version.json，与本地 App 版本做精确比对。
 * `unavailable`（断网 / 无文件）由门闸放行进离线，禁止据此死锁登录页。
 */
import { getCurrentPocketBaseUrl } from '@/api/pocketbase'
import {
  compareVersions,
  getCurrentAppVersion,
  normalizeVersion,
} from '@/lib/appUpdate'

/** 握手结果：一致 / App 偏旧 / 服务端偏旧 / 网络或清单不可用 */
export type ServerVersionStatus =
  | 'match'
  | 'client_older'
  | 'client_newer'
  | 'unavailable'

export type ServerVersionCheck = {
  status: ServerVersionStatus
  clientVersion: string
  serverVersion: string
}

/**
 * @description 请求服务端静态 server_version.json
 * @param baseUrl PocketBase 根地址；默认当前已配置地址
 * @returns 规范化 version，失败返回空串
 */
export async function fetchServerVersion(baseUrl?: string): Promise<string> {
  const root = (baseUrl ?? getCurrentPocketBaseUrl()).replace(/\/+$/, '')
  const url = `${root}/server_version.json`
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) return ''
  const data = (await res.json()) as { version?: unknown }
  return normalizeVersion(String(data.version ?? ''))
}

/**
 * @description 比对本地 App 与服务端产品版本；网络失败返回 unavailable（调用方应放行离线）
 */
export async function checkServerVersionMatch(
  baseUrl?: string,
): Promise<ServerVersionCheck> {
  const clientVersion = await getCurrentAppVersion()
  try {
    const serverVersion = await fetchServerVersion(baseUrl)
    if (!serverVersion) {
      return { status: 'unavailable', clientVersion, serverVersion: '' }
    }
    const cmp = compareVersions(clientVersion, serverVersion)
    if (cmp === 0) return { status: 'match', clientVersion, serverVersion }
    if (cmp < 0) return { status: 'client_older', clientVersion, serverVersion }
    return { status: 'client_newer', clientVersion, serverVersion }
  } catch {
    return { status: 'unavailable', clientVersion, serverVersion: '' }
  }
}
