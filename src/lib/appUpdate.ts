/**
 * @file App 全量更新（检查 / 系统下载 APK）
 * @description
 * 清单优先读 PocketBase `/version.json`（或 VITE_UPDATE_MANIFEST_URL），失败再回退 GitHub Releases。
 * Android 全量包交给系统浏览器/下载管理器（Browser.open），避免 App 内 fetch 切后台断流却误判成功。
 * 旧的应用内 Filesystem.downloadFile 路径仍保留严格体积校验，仅作兜底，默认 UI 不再走。
 */
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { getCurrentPocketBaseUrl } from '@/api/pocketbase'

/** 远端版本清单归一化结构 */
export type AppReleaseInfo = {
  version: string
  apkUrl: string
  iosUrl?: string
  /** 旧版纯文本 changelog / GitHub body */
  notes?: string
  /** version.json 的 releaseNotes：多段字符串（可含换行），或解析自 highlight/optimize/fix */
  releaseNotes?: string[] | string
}

/**
 * @description 把 highlight / optimize / fix 对象收成多段文字（每段可含换行）
 */
function sectionsFromNotesObject(raw: Record<string, unknown>): string[] | undefined {
  const labels: { key: string; title: string }[] = [
    { key: 'highlight', title: '重点新增' },
    { key: 'optimize', title: '体验优化' },
    { key: 'fix', title: '问题修复' },
  ]
  const sections: string[] = []
  for (const { key, title } of labels) {
    const value = raw[key]
    if (!Array.isArray(value)) continue
    const items = value
      .map((item) => String(item ?? '').trim())
      .filter(Boolean)
    if (items.length === 0) continue
    sections.push(`${title}：\n${items.map((item) => `- ${item}`).join('\n')}`)
  }
  return sections.length > 0 ? sections : undefined
}

/**
 * @description 从 JSON 多字段别名解析更新说明，兼容新旧清单。
 * 支持：string[]（元素内可含 \\n）、{ highlight, optimize, fix }、纯字符串。
 */
function parseReleaseNotes(data: Record<string, unknown>): string[] | string | undefined {
  const raw = data.releaseNotes ?? data.release_notes
  if (Array.isArray(raw)) {
    const items = raw
      .map((item) => String(item ?? '').trim())
      .filter(Boolean)
    return items.length > 0 ? items : undefined
  }
  if (raw && typeof raw === 'object') {
    const fromObject = sectionsFromNotesObject(raw as Record<string, unknown>)
    if (fromObject) return fromObject
  }
  if (typeof raw === 'string' && raw.trim()) return raw.trim()

  const legacy = String(data.notes ?? data.changelog ?? '').trim()
  return legacy || undefined
}

type ApkInstallerPlugin = {
  install(options: { path: string }): Promise<void>
}

/** 原生 FileProvider 安装插件（仅 Android） */
const ApkInstaller = registerPlugin<ApkInstallerPlugin>('ApkInstaller')

/** 下载目录：External 比 Cache 更不易被系统清半截，小米装包也更稳 */
const APK_DIR = Directory.External

/** 过小几乎必是坏包 / 错误页 */
const MIN_APK_BYTES = 1024 * 1024

/** GitHub Releases API：清单与自建 version.json 都不可用时的兜底 */
const GITHUB_LATEST =
  'https://api.github.com/repos/CriceQ/TripLedger/releases/latest'

/**
 * @description 去掉前导 v/V，统一 semver 比较输入
 * @param value 原始版本串
 * @returns 规范化版本
 */
export function normalizeVersion(value: string | undefined | null): string {
  return String(value ?? '')
    .trim()
    .replace(/^v/i, '')
}

/**
 * @description 取 SemVer 主版本号（如 1.7.0 → 1）；非法则 0
 */
export function majorVersion(value: string | undefined | null): number {
  const head = normalizeVersion(value).split(/[.+-]/)[0]
  const n = parseInt(head ?? '', 10)
  return Number.isFinite(n) ? n : 0
}

/** 主版本号是否相同（用于判断库表是否基本兼容） */
export function sameMajorVersion(a: string, b: string): boolean {
  return majorVersion(a) === majorVersion(b)
}

/**
 * @description 比较类 semver 字符串（按 `.` `+` `-` 分段取整）
 * @param a 左操作数
 * @param b 右操作数
 * @returns 1 if a>b, -1 if a<b, 0 if equal
 */
export function compareVersions(a: string, b: string): number {
  const pa = normalizeVersion(a)
    .split(/[.+-]/)
    .map((n) => parseInt(n, 10) || 0)
  const pb = normalizeVersion(b)
    .split(/[.+-]/)
    .map((n) => parseInt(n, 10) || 0)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff > 0) return 1
    if (diff < 0) return -1
  }
  return 0
}

/**
 * @description 读取当前 App 版本：原生优先 App.getInfo，失败回落构建期 __APP_VERSION__
 * @returns 规范化版本号
 */
export async function getCurrentAppVersion(): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    try {
      const info = await App.getInfo()
      const version = normalizeVersion(info.version)
      if (version) return version
    } catch {
      // 插件异常时用构建常量，保证检查更新仍可用
    }
  }
  return normalizeVersion(__APP_VERSION__)
}

/**
 * @description 拉取并校验 version.json；缺 version 或 apkUrl 视为无效
 * @param url 清单 URL
 * @returns AppReleaseInfo 或 null
 */
async function fetchVersionJson(url: string): Promise<AppReleaseInfo | null> {
  // 加时间戳，避免运营商 / 反向代理把旧 version.json 缓存成「永远最新是 1.6.x」
  const bust = url.includes('?') ? `&_=${Date.now()}` : `?_=${Date.now()}`
  const res = await fetch(`${url}${bust}`, { cache: 'no-store' })
  if (!res.ok) return null
  const data = (await res.json()) as Record<string, unknown>
  const version = normalizeVersion(
    String(data.version ?? data.latestVersion ?? ''),
  )
  const apkUrl = String(data.apkUrl ?? data.apk_url ?? data.url ?? '').trim()
  if (!version || !apkUrl) return null
  const iosUrl = String(data.iosUrl ?? data.ios_url ?? '').trim()
  const releaseNotes = parseReleaseNotes(data)
  const notes = String(data.notes ?? data.changelog ?? '').trim()
  return {
    version,
    apkUrl,
    iosUrl: iosUrl || undefined,
    notes: notes || undefined,
    releaseNotes,
  }
}

/**
 * @description 从 GitHub latest release 资产中找 .apk
 */
async function fetchGithubLatest(): Promise<AppReleaseInfo | null> {
  const res = await fetch(GITHUB_LATEST, {
    headers: { Accept: 'application/vnd.github+json' },
    cache: 'no-store',
  })
  if (!res.ok) return null
  const data = (await res.json()) as {
    tag_name?: string
    name?: string
    body?: string
    assets?: Array<{ name?: string; browser_download_url?: string }>
  }
  const version = normalizeVersion(data.tag_name ?? data.name)
  const assets = Array.isArray(data.assets) ? data.assets : []
  const apk = assets.find((asset) => /\.apk$/i.test(String(asset.name ?? '')))
  const apkUrl = String(apk?.browser_download_url ?? '').trim()
  if (!version || !apkUrl) return null
  const body = String(data.body ?? '').trim()
  return {
    version,
    apkUrl,
    notes: body || undefined,
    releaseNotes: body || undefined,
  }
}

/**
 * @description 按候选源顺序取最新版本；全部失败抛中文错误供 Toast
 * @returns 最新 AppReleaseInfo
 * @throws 网络/清单均不可用
 */
export async function fetchLatestRelease(): Promise<AppReleaseInfo> {
  const pbBase = getCurrentPocketBaseUrl().replace(/\/$/, '')
  const envUrl = String(import.meta.env.VITE_UPDATE_MANIFEST_URL ?? '').trim()
  // 环境变量优先（测试用），否则读当前 PB 同源 version.json
  const candidates = [envUrl, `${pbBase}/version.json`].filter(Boolean)

  for (const url of candidates) {
    try {
      const info = await fetchVersionJson(url)
      if (info) return info
    } catch {
      // 试下一个源（HTML 误当 JSON、CORS 等）
    }
  }

  try {
    const gh = await fetchGithubLatest()
    if (gh) return gh
  } catch {
    // 继续抛统一文案
  }

  throw new Error('无法获取版本信息，请检查网络后重试')
}

export type UpdateCheckResult =
  | { status: 'latest'; current: string; latest: string }
  | { status: 'available'; current: string; latest: AppReleaseInfo }

/** localStorage：记录已下载 APK 的版本/URL/相对路径，避免重复下 */
const APK_CACHE_META_KEY = 'shilv.apkUpdateCache'

type ApkCacheMeta = {
  version: string
  apkUrl: string
  path: string
}

/**
 * @description 缓存文件名：扁平放在 Cache 根，规避部分机型嵌套目录 ENOENT
 */
function apkCachePath(version: string): string {
  return `tripledger-update-v${normalizeVersion(version)}.apk`
}

function readApkCacheMeta(): ApkCacheMeta | null {
  try {
    const raw = localStorage.getItem(APK_CACHE_META_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<ApkCacheMeta>
    const version = normalizeVersion(data.version)
    const apkUrl = String(data.apkUrl ?? '').trim()
    const path = String(data.path ?? '').trim()
    if (!version || !apkUrl || !path) return null
    return { version, apkUrl, path }
  } catch {
    // 损坏的 meta：当作无缓存
    return null
  }
}

function writeApkCacheMeta(meta: ApkCacheMeta): void {
  localStorage.setItem(APK_CACHE_META_KEY, JSON.stringify(meta))
}

/**
 * @description 清除 APK 缓存元数据（已是最新版时调用）
 */
export function clearApkCacheMeta(): void {
  localStorage.removeItem(APK_CACHE_META_KEY)
}

/**
 * @description 删除本地坏包（切后台半截文件等）
 */
async function deleteLocalApk(path: string): Promise<void> {
  try {
    await Filesystem.deleteFile({ path, directory: APK_DIR })
  } catch {
    // ignore
  }
}

/**
 * @description 若文件存在且体积可信则返回可安装 file URI；否则删掉坏包。
 * @param expectedSize HEAD 拿到的 Content-Length；0 表示无法校验，仅做最小体积检查
 */
async function resolveCacheUri(
  path: string,
  expectedSize = 0,
): Promise<string | null> {
  try {
    const st = await Filesystem.stat({ path, directory: APK_DIR })
    const size = Number(st.size) || 0
    if (size < MIN_APK_BYTES) {
      await deleteLocalApk(path)
      return null
    }
    if (expectedSize > 0 && size !== expectedSize) {
      await deleteLocalApk(path)
      return null
    }
    const uri = await Filesystem.getUri({ path, directory: APK_DIR })
    return uri.uri || null
  } catch {
    return null
  }
}

/**
 * @description HEAD 取 Content-Length；拿不到则返回 0（跳过严格比对）。
 */
async function fetchApkContentLength(apkUrl: string): Promise<number> {
  try {
    const res = await fetch(apkUrl, { method: 'HEAD', cache: 'no-store' })
    if (!res.ok) return 0
    const raw = res.headers.get('content-length')
    const n = Number(raw)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch {
    return 0
  }
}

/**
 * @description 查找本机已下载的同版本+同 URL 安装包
 * @param version 目标版本
 * @param apkUrl 下载地址（URL 变更则视为新包，不复用）
 * @returns file URI 或 null
 */
export async function findCachedApk(
  version: string,
  apkUrl: string,
): Promise<string | null> {
  const wantVersion = normalizeVersion(version)
  const wantUrl = apkUrl.trim()
  if (!wantVersion || !wantUrl) return null

  // 有 Content-Length 时必须一致，杜绝切后台半截包被当成可安装
  const expectedSize = await fetchApkContentLength(wantUrl)

  const meta = readApkCacheMeta()
  if (
    meta &&
    meta.version === wantVersion &&
    meta.apkUrl === wantUrl
  ) {
    const uri = await resolveCacheUri(meta.path, expectedSize)
    if (uri) return uri
    clearApkCacheMeta()
  }

  // meta 丢失但文件还在：按稳定文件名找回并回写 meta
  const path = apkCachePath(wantVersion)
  const uri = await resolveCacheUri(path, expectedSize)
  if (uri) {
    writeApkCacheMeta({ version: wantVersion, apkUrl: wantUrl, path })
    return uri
  }
  return null
}

/**
 * @description Android：把 APK 链接交给系统浏览器/下载管理器。
 * 切后台由系统 DownloadManager 续传，避免 App 内流中断却误判成功。
 */
export async function openSystemApkDownload(apkUrl: string): Promise<void> {
  const url = apkUrl.trim()
  if (!url) throw new Error('缺少 APK 下载地址')
  // 清掉可能半截的应用内缓存，避免之后误提示「可直接安装」
  clearApkCacheMeta()
  await Browser.open({ url })
}

/**
 * @description 对比本地与远端版本
 * @returns latest 或 available；已最新时顺带清旧缓存
 */
export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const [current, latest] = await Promise.all([
    getCurrentAppVersion(),
    fetchLatestRelease(),
  ])
  if (compareVersions(latest.version, current) > 0) {
    return { status: 'available', current, latest }
  }
  // 已最新：丢掉指向旧目标的安装包元数据，避免 UI 误显示「可直接安装」
  clearApkCacheMeta()
  return { status: 'latest', current, latest: latest.version }
}

/**
 * @description 下载 APK 到 Cache；已有缓存则直接返回并上报 100%
 * @param version 版本号（用于文件名）
 * @param apkUrl 下载 URL
 * @param onProgress 0–100 进度回调
 * @returns 本地 file URI/path，供 installDownloadedApk
 * @throws 下载失败或路径缺失
 */
export async function downloadApk(
  version: string,
  apkUrl: string,
  onProgress: (percent: number) => void,
): Promise<string> {
  const cached = await findCachedApk(version, apkUrl)
  if (cached) {
    onProgress(100)
    return cached
  }

  // 同版本固定路径：二次更新覆盖同一文件，不堆积垃圾
  const path = apkCachePath(version)
  const expectedSize = await fetchApkContentLength(apkUrl)
  let backgrounded = false
  const onVisibility = () => {
    if (document.hidden) backgrounded = true
  }
  document.addEventListener('visibilitychange', onVisibility)

  const progressHandle = await Filesystem.addListener('progress', (event) => {
    const total = Number(event.contentLength) || expectedSize || 0
    // 部分服务器不给 Content-Length：无法算百分比则跳过，避免 NaN
    if (total <= 0) return
    const percent = Math.max(
      0,
      Math.min(100, Math.round((Number(event.bytes) / total) * 100)),
    )
    onProgress(percent)
  })

  try {
    try {
      await Filesystem.deleteFile({ path, directory: APK_DIR })
    } catch {
      // 文件本就不存在：忽略
    }

    const result = await Filesystem.downloadFile({
      url: apkUrl,
      path,
      directory: APK_DIR,
      progress: true,
      recursive: true,
    })

    const st = await Filesystem.stat({ path, directory: APK_DIR })
    const size = Number(st.size) || 0
    if (size < MIN_APK_BYTES) {
      await deleteLocalApk(path)
      throw new Error('下载中断，请重试')
    }
    // 有 Content-Length 时必须严格相等，否则禁止安装
    if (expectedSize > 0 && size !== expectedSize) {
      await deleteLocalApk(path)
      throw new Error('下载中断，请重试')
    }
    // 切过后台且拿不到 Content-Length：宁可让用户重下，也不装可能半截的包
    if (backgrounded && expectedSize <= 0) {
      await deleteLocalApk(path)
      throw new Error('下载中断，请重试')
    }

    onProgress(100)

    const uri = await Filesystem.getUri({ path, directory: APK_DIR })
    const local = uri.uri || result.path
    if (!local) throw new Error('下载完成但未找到安装包路径')

    writeApkCacheMeta({
      version: normalizeVersion(version),
      apkUrl: apkUrl.trim(),
      path,
    })
    return local
  } finally {
    document.removeEventListener('visibilitychange', onVisibility)
    await progressHandle.remove()
  }
}

/**
 * @description 调起系统安装界面（Android FileProvider）
 * @param filePath downloadApk 返回的路径/URI
 * @throws 非 Android 或插件失败
 */
export async function installDownloadedApk(filePath: string): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') {
    throw new Error('仅 Android 支持应用内安装 APK')
  }
  await ApkInstaller.install({ path: filePath })
}

/**
 * @description iOS 无法侧载：打开 App Store 搜索或清单里的 iosUrl
 * @param iosUrl 可选商店链接
 */
export async function openIosUpdate(iosUrl?: string): Promise<void> {
  const url =
    (iosUrl && iosUrl.trim()) ||
    'https://apps.apple.com/search?term=%E6%8B%BE%E6%97%85'
  await Browser.open({ url })
}
