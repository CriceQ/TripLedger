/**
 * @file 行政区划地点库（china-division）
 * @description
 * 基于省市区 JSON 构建可搜索 Place 与别名表，供 LocationField 联想与 resolveLocation 归类。
 * 直辖市（11/12/31/50）按「省」级条目加入，避免只有「市辖区」无城市名可搜。
 */
import areas from 'china-division/dist/areas.json'
import cities from 'china-division/dist/cities.json'
import regions from 'china-division/dist/HK-MO-TW.json'
import provinces from 'china-division/dist/provinces.json'

/** 联想列表项：行政区代码 + 展示名 + 所属省短名 */
export type Place = {
  code: string
  name: string
  province: string
}

/** 无独立城市语义的占位名，搜索中跳过 */
const SKIPPED_CITY_NAMES = new Set([
  '市辖区',
  '县',
  '省直辖县级行政区划',
  '自治区直辖县级行政区划',
])

const provinceName = new Map(provinces.map((province) => [province.code, province.name]))

/** 省名缩短：去掉自治区/省/市后缀，列表更紧凑 */
function shortProvince(name: string) {
  return name
    .replace(/维吾尔自治区|壮族自治区|回族自治区|自治区$/, '')
    .replace(/特别行政区$/, '')
    .replace(/省$/, '')
    .replace(/市$/, '')
}

/**
 * @description 构建去重后的地点表；同「裸名+省」只保留一条，避免市/县重复刷屏
 */
function buildPlaces(): Place[] {
  const places: Place[] = []
  const seen = new Set<string>()

  function add(place: Place) {
    // 用裸名+省做身份：乌鲁木齐市 / 乌鲁木齐 只留一条
    const key = `${bareName(place.name)}\u0000${place.province}`
    if (seen.has(key)) return
    seen.add(key)
    places.push(place)
  }

  for (const province of provinces) {
    // 11京 12津 31沪 50渝：直辖市本身当作可选「城市」
    if (province.code === '11' || province.code === '12' || province.code === '31' || province.code === '50') {
      add({
        code: province.code,
        name: province.name,
        province: shortProvince(province.name),
      })
    }
  }

  for (const city of cities) {
    if (SKIPPED_CITY_NAMES.has(city.name)) continue
    const province = provinceName.get(city.provinceCode) ?? ''
    add({
      code: city.code,
      name: city.name,
      province: shortProvince(province),
    })
  }

  for (const area of areas) {
    const province = provinceName.get(area.provinceCode) ?? ''
    add({
      code: area.code,
      name: area.name,
      province: shortProvince(province),
    })
  }

  for (const [region, groups] of Object.entries(regions)) {
    if (region === '台湾省') {
      for (const city of Object.keys(groups)) {
        add({ code: `tw-${city}`, name: city, province: '台湾' })
      }
      continue
    }
    const name = region.replace(/特别行政区$/, '')
    add({ code: `region-${name}`, name, province: name })
  }

  return places
}

/** 全量地点（模块加载时构建一次） */
export const places = buildPlaces()

/** 去掉市/区/县等后缀，便于模糊匹配与去重 */
function bareName(name: string) {
  return name.replace(/(特别行政区|自治州|地区|盟|市|区|县)$/, '')
}

type CityAlias = {
  alias: string
  city: string
  province: string
  /** 0=市/直辖市级；1=区县级（解析时市级优先） */
  level: 0 | 1
}

/** 展示用城市名：去掉末尾「市」 */
function displayCity(name: string) {
  return name.endsWith('市') ? name.slice(0, -1) : name
}

/**
 * @description 构建别名表：全称/短名均可命中；区县挂到所属市
 */
function buildAliases(): CityAlias[] {
  const aliases: CityAlias[] = []
  const cityByCode = new Map(cities.map((city) => [city.code, city]))

  function add(alias: string, city: string, province: string, level: 0 | 1) {
    const text = alias.trim()
    if (text.length < 2 || SKIPPED_CITY_NAMES.has(text)) return
    aliases.push({ alias: text, city, province, level })
  }

  for (const province of provinces) {
    if (province.code !== '11' && province.code !== '12' && province.code !== '31' && province.code !== '50') {
      continue
    }
    const city = displayCity(province.name)
    const label = shortProvince(province.name)
    add(province.name, city, label, 0)
    add(city, city, label, 0)
  }

  for (const city of cities) {
    if (SKIPPED_CITY_NAMES.has(city.name)) continue
    const label = displayCity(city.name)
    const province = shortProvince(provinceName.get(city.provinceCode) ?? '')
    add(city.name, label, province, 0)
    add(label, label, province, 0)
  }

  for (const area of areas) {
    const parent = cityByCode.get(area.cityCode)
    const province = shortProvince(provinceName.get(area.provinceCode) ?? '')
    if (!parent) continue
    const city = SKIPPED_CITY_NAMES.has(parent.name)
      ? displayCity(
          parent.provinceCode === '11' ||
            parent.provinceCode === '12' ||
            parent.provinceCode === '31' ||
            parent.provinceCode === '50'
            ? (provinceName.get(parent.provinceCode) ?? area.name)
            : area.name,
        )
      : displayCity(parent.name)
    add(area.name, city, province, 1)
    add(displayCity(area.name), city, province, 1)
  }

  for (const [region, groups] of Object.entries(regions)) {
    if (region === '台湾省') {
      for (const city of Object.keys(groups)) {
        const label = displayCity(city)
        add(city, label, '台湾', 0)
        add(label, label, '台湾', 0)
      }
      continue
    }
    const label = region.replace(/特别行政区$/, '')
    add(region, label, label, 0)
    add(label, label, label, 0)
  }

  return aliases
}

const cityAliases = buildAliases()

/**
 * @description 在同级命中中选「最长且最早出现」的唯一城市；多城市并列则放弃，避免误判
 */
function pickAlias(hits: CityAlias[], text: string) {
  if (hits.length === 0) return undefined
  const longest = Math.max(...hits.map((hit) => hit.alias.length))
  let top = hits.filter((hit) => hit.alias.length === longest)
  top = [...top].sort((a, b) => text.indexOf(a.alias) - text.indexOf(b.alias))
  const earliest = text.indexOf(top[0].alias)
  top = top.filter((hit) => text.indexOf(hit.alias) === earliest)
  const names = new Set(top.map((hit) => hit.city))
  return names.size === 1 ? top[0] : undefined
}

/**
 * @description 从自由文本地点解析城市与省；先市级别名再区县，失败则原样 +「其他」
 * @param location 用户输入的地点串
 * @returns { city, province }
 */
export function resolveLocation(location: string): { city: string; province: string } {
  const text = location.trim()
  if (!text) return { city: '', province: '' }

  const hits = cityAliases.filter((item) => text.includes(item.alias))
  const match =
    pickAlias(
      hits.filter((item) => item.level === 0),
      text,
    ) ??
    pickAlias(
      hits.filter((item) => item.level === 1),
      text,
    )

  if (!match) return { city: text, province: '其他' }
  return { city: match.city, province: match.province || '其他' }
}

/**
 * @description 地点联想：精确 > 前缀(城市) > 前缀 > 包含(城市) > 包含；默认最多 8 条
 * @param query 关键字
 * @param limit 返回条数上限（默认 8，避免下拉过长）
 * @returns Place[]
 */
export function searchPlaces(query: string, limit = 8): Place[] {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return []

  const ranked = places
    .map((place) => {
      const name = place.name.toLowerCase()
      const bare = bareName(place.name).toLowerCase()
      const cityLike = /(市|自治州|特别行政区)$/.test(place.name)
      // score 越小越靠前：0 精确 … 4 弱包含；5 占位未用
      let score = 5
      if (name === keyword || bare === keyword) score = 0
      else if ((name.startsWith(keyword) || bare.startsWith(keyword)) && cityLike) score = 1
      else if (name.startsWith(keyword) || bare.startsWith(keyword)) score = 2
      else if ((name.includes(keyword) || bare.includes(keyword)) && cityLike) score = 3
      else if (name.includes(keyword) || bare.includes(keyword)) score = 4
      else return null
      return { place, score }
    })
    .filter((item): item is { place: Place; score: number } => item !== null)
    .sort(
      (a, b) =>
        a.score - b.score ||
        a.place.name.length - b.place.name.length ||
        a.place.name.localeCompare(b.place.name, 'zh'),
    )

  // 再按裸名+省去重（如乌鲁木齐市 / 乌鲁木齐县）
  const deduped: Place[] = []
  const seen = new Set<string>()
  for (const item of ranked) {
    const key = `${bareName(item.place.name)}\u0000${item.place.province}`
    if (seen.has(key)) continue
    seen.add(key)
    deduped.push(item.place)
    if (deduped.length >= limit) break
  }
  return deduped
}
