/**
 * @file 行程封面的纯计算与封面图地址
 * @description
 * 封面先垫本地 SVG，必应图预加载成功后再淡入。URL 记在模块级 Set：
 * 离开再回到明细时卡片会重挂载，缓存图片常常跳过 onLoad，仍要直接显示照片。
 */
import { CURRENCIES, type Expense } from '@/types'

/** 本地 SVG 插画，始终垫在必应照片之下，作为离线或加载失败的兜底。 */
export const SVG_COVERS = [
  '/images/covers/cover-1.svg',
  '/images/covers/cover-2.svg',
  '/images/covers/cover-3.svg',
  '/images/covers/cover-4.svg',
  '/images/covers/cover-5.svg',
] as const

/** 这些城市全名优先整词保留，再考虑截成 2–3 字，避免「乌鲁木齐」被切成「乌鲁木」。 */
const LONG_CITY_PREFIXES = [
  '乌鲁木齐',
  '呼和浩特',
  '哈尔滨',
  '石家庄',
  '西双版纳',
  '张家界',
  '景德镇',
  '秦皇岛',
  '连云港',
  '防城港',
  '三亚',
  '鼓浪屿',
] as const

/**
 * @description 用行程名字符码求和。同一行程始终落到同一张 SVG，刷新不换图。
 * @param name 行程名
 * @returns 非负整数，再对封面张数取模
 */
export function hashTripName(name: string): number {
  let sum = 0
  for (const char of name) sum += char.charCodeAt(0)
  return sum
}

/**
 * @description 去掉年月后缀，再取短城市关键词用于搜图。长城市名先整词匹配，再截 2–3 字。
 * @param tripName 完整行程名
 * @returns 搜图用的短城市词；空名时为「旅行」
 */
export function extractCityKeyword(tripName: string): string {
  const bare = tripName
    .replace(/(\d{4}年\d{1,2}月)$/, '')
    .replace(/\|+/g, ' ')
    .replace(/\s+/g, '')
    .trim()
  for (const prefix of LONG_CITY_PREFIXES) {
    if (bare.startsWith(prefix)) return prefix
  }
  const cjk = bare.match(/^[\u4e00-\u9fff]{2,4}/)
  // 最多 3 字：4 字命中也会截短，搜图词过长命中变差
  if (cjk) return cjk[0].slice(0, 3)
  return bare.slice(0, 3) || '旅行' // 无中文或空名时仍给必应一个可搜词
}

/**
 * @description 拼必应缩略图地址。更大缩略图，c=7 为智能裁剪，让 background-size:cover 铺满卡片。
 * @param city 短城市关键词
 * @returns 带 1200×600 与 c=7 的图片 URL
 */
export function bingScenicUrl(city: string) {
  const q = encodeURIComponent(`${city} 旅游 风景`)
  // 1200×600 缩略图 + c=7（智能裁剪），让 background-size:cover 铺满卡片
  return `https://tse1.mm.bing.net/th?q=${q}&w=1200&h=600&c=7&rs=1`
}

/**
 * @description 按行程名哈希取一张本地 SVG。对张数取模，下标始终落在数组内。
 * @param name 行程名
 * @returns 封面 SVG 路径
 */
export function svgCoverFor(name: string) {
  return SVG_COVERS[hashTripName(name) % SVG_COVERS.length]
}

/** 离开再返回明细时 TripCard 会重挂载；已缓存图片常常跳过 onLoad，用这个集合记住已加载 URL，避免封面闪回占位图。 */
export const loadedScenicUrls = new Set<string>()

/**
 * @description 预加载必应图。已记录的 URL 直接当成功：缓存图重挂载时常跳过 onLoad。
 * @param src 必应图片地址
 * @returns 加载成功 true；失败 false，调用方继续显示 SVG
 */
export function preloadScenic(src: string): Promise<boolean> {
  if (loadedScenicUrls.has(src)) return Promise.resolve(true)
  return new Promise((resolve) => {
    const img = new Image()
    // 不带 Referer，降低必应按来源拒图的概率
    img.referrerPolicy = 'no-referrer'
    img.onload = () => {
      loadedScenicUrls.add(src)
      resolve(true)
    }
    img.onerror = () => resolve(false)
    img.src = src
    // 命中内存缓存时 complete 已为 true，onload 可能不再触发
    if (img.complete && img.naturalWidth > 0) {
      loadedScenicUrls.add(src)
      resolve(true)
    }
  })
}

/**
 * @description 从 ISO 日期取出「YYYY年M月」。对不上格式则空串，卡片改显示破折号。
 * @param date YYYY-MM-DD 或更长的 ISO 日期
 * @returns 周期文案；无法解析时为空串
 */
export function periodFromIso(date: string) {
  const match = /^(\d{4})-(\d{2})/.exec(date)
  if (!match) return ''
  return `${match[1]}年${Number(match[2])}月`
}

/**
 * @description 折叠分隔符。清洗后为空则「未命名」，封面标题不留白。
 * @param raw 行程名里的城市段
 * @returns 展示用城市；空白时为「未命名」
 */
function cleanCityLabel(raw: string): string {
  const cleaned = raw
    .replace(/\|+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || '未命名'
}

/**
 * @description 拆「城市 + 末尾年月(日常)?」。对不上整段格式时周期为空，城市仍走清洗。
 * @param name 完整行程名
 * @returns city 为展示城市，period 为末尾年月或空串（不含「日常」）
 */
export function splitTripName(name: string): { city: string; period: string } {
  const match = /^(.*?)(\d{4}年\d{1,2}月)(日常)?\s*$/.exec(name.trim())
  if (!match) return { city: cleanCityLabel(name), period: '' }
  const placeRaw = match[1].trim()
  const period = match[2]
  const daily = Boolean(match[3])
  // 无城市的日常月账：主标题用「2026年11月」，副标题「日常」
  if (!placeRaw && daily) {
    return { city: period, period: '日常' }
  }
  if (!placeRaw) {
    return { city: period, period: '' }
  }
  return { city: cleanCityLabel(placeRaw), period }
}

/**
 * @description 编辑弹窗回填。能解析则用名称里的年月，否则用今天，避免滚轮空值。
 * 支持「…2026年11月日常」；多重错误拼接时取最后一段年月。
 * @param name 正在编辑的行程名
 * @returns 城市、年、月（月不补零，与滚轮 value 一致）
 */
export function parseTripParts(name: string): { city: string; year: string; month: string } {
  const text = name.trim()
  const matches = [...text.matchAll(/(\d{4})年(\d{1,2})月(日常)?/g)]
  const now = new Date()
  if (matches.length === 0) {
    return {
      city: cleanCityLabel(text),
      // 名称里没有年月时滚轮仍需合法初值
      year: String(now.getFullYear()),
      month: String(now.getMonth() + 1),
    }
  }
  const last = matches[matches.length - 1]
  const place = text.slice(0, matches[0].index ?? 0)
  return {
    city: cleanCityLabel(place),
    year: last[1],
    month: String(Number(last[2])),
  }
}

/**
 * @description 按币种累加。预设 CURRENCIES 在前，账本里出现的其它币种追加；缺键按 0。
 * @param expenses 该行程下的账单
 * @returns 按展示顺序排列的币种合计
 */
export function currencyTotals(expenses: Expense[]) {
  const totals = new Map<string, number>()
  for (const expense of expenses) {
    totals.set(expense.currency, (totals.get(expense.currency) ?? 0) + expense.amount)
  }
  const ordered = [
    ...CURRENCIES.filter((currency) => totals.has(currency)),
    ...[...totals.keys()].filter(
      (currency) => !(CURRENCIES as readonly string[]).includes(currency),
    ),
  ]
  return ordered.map((currency) => ({
    currency,
    // ordered 里理论都有键；缺省 0，避免 Map 不同步时金额变成 undefined
    amount: totals.get(currency) ?? 0,
  }))
}

/**
 * @description 取最晚的 ISO 日期。日期串可直接比较；空数组得到空串。
 * @param dates 账单日期或行程自带日期
 * @returns 最晚日期；没有日期时为空串
 */
export function latestDate(dates: string[]) {
  return dates.reduce((latest, date) => (date > latest ? date : latest), '')
}

/**
 * @description 从行程名末尾「YYYY年M月」得到可比较的排序键（月份补零，避免 10 月排在 6 月前面出错）。
 * @param name 完整行程名
 * @returns 形如 `2026-10`；无年月后缀则空串
 */
export function tripPeriodSortKey(name: string): string {
  const match = name.trim().match(/(\d{4})年(\d{1,2})月(?:日常)?\s*$/)
  if (!match) return ''
  return `${match[1]}-${String(Number(match[2])).padStart(2, '0')}`
}

/**
 * @description 按行程名中的年月倒序（新→旧）。无年月时退到名称本身倒序。
 * 用于同城弹窗列表、足迹封面次排序等，保证「2026年10月」排在「2026年6月」之上。
 */
export function compareTripNamesByPeriodDesc(a: string, b: string): number {
  const keyA = tripPeriodSortKey(a)
  const keyB = tripPeriodSortKey(b)
  if (keyA && keyB && keyA !== keyB) return keyB.localeCompare(keyA)
  if (keyA && !keyB) return -1
  if (!keyA && keyB) return 1
  return b.localeCompare(a, 'zh')
}
