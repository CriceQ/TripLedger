/**
 * @file 账本名称展示、本地当前账本缓存
 * @description
 * 账本名称一律信任数据库 `spaces.name`，禁止按当前用户动态拼接「xx的账本」。
 */

/** localStorage：记住上次选中的账本，冷启动可恢复 */
const CURRENT_SPACE_KEY = 'shilv.currentSpaceId'

/**
 * @description 读取本地缓存的当前账本 id
 * @returns 非空 id 或 null
 */
export function loadSavedSpaceId(): string | null {
  const id = localStorage.getItem(CURRENT_SPACE_KEY)?.trim() ?? ''
  return id || null
}

/**
 * @description 持久化当前账本；传空则清除（退出最后一个账本时）
 * @param id 账本 id 或 null
 */
export function saveCurrentSpaceId(id: string | null): void {
  const next = id?.trim() ?? ''
  if (!next) {
    localStorage.removeItem(CURRENT_SPACE_KEY)
    return
  }
  localStorage.setItem(CURRENT_SPACE_KEY, next)
}

/**
 * @description
 * 个人默认账本命名：有展示名则「{名}的账本」，否则「我的账本」。
 * 仅用于**新建**首本/兜底本；列表标题仍只信库内 `spaces.name`，禁止在 UI 里动态改写。
 * @param name 用户昵称或邮箱前缀
 * @returns 账本名称
 */
export function spaceNameFromUser(name?: string | null): string {
  const label = name?.trim()
  if (!label || label === '我') return '我的账本'
  return `${label}的账本`
}

/**
 * @description
 * 账本展示标题：强制返回库内 name。第二参数保留仅为兼容旧调用签名，故意忽略，
 * 避免再出现「B 看到全是 A的账本 / 转让后再加入变成我的账本」的显示污染。
 * @param spaceName 数据库 spaces.name
 * @param _userName 已废弃，勿用于拼接
 * @returns trim 后的名称，空则「未命名账本」
 */
export function displaySpaceLabel(spaceName: string, _userName?: string | null): string {
  return String(spaceName ?? '').trim() || '未命名账本'
}

/**
 * @description 过滤本地/脚本种下的测试账本，避免出现在正式列表
 * @param name 账本名
 * @returns 是否为噪声名
 */
export function isNoiseSpaceName(name: string): boolean {
  return /debug-create-test/i.test(name.trim())
}

/**
 * @description
 * 判断是否像「个人默认账本」名称（我的账本 / xx的账本）。
 * 仅供 reclaimPersonalSpaces 在「已确认 owner=自己」的候选里做名称匹配；
 * 不得单独用本函数扫全库——「我的账本」是通用名，会误伤他人账本。
 * UI 不得用此逻辑改写标题。
 * @param spaceName 账本名
 * @param displayName 当前用户展示名（匹配旧拼接规则）
 * @returns 是否视为可回收的个人账本名
 */
export function isPersonalSpaceName(spaceName: string, displayName?: string | null): boolean {
  const name = spaceName.trim()
  if (!name || isNoiseSpaceName(name)) return false
  if (name === '我的账本') return true
  const label = displayName?.trim() || '我'
  return name === `${label}的账本` || name === spaceNameFromUser(displayName)
}
