import areas from 'china-division/dist/areas.json'
import cities from 'china-division/dist/cities.json'
import regions from 'china-division/dist/HK-MO-TW.json'
import provinces from 'china-division/dist/provinces.json'

export type Place = {
  code: string
  name: string
  province: string
}

const SKIPPED_CITY_NAMES = new Set([
  '市辖区',
  '县',
  '省直辖县级行政区划',
  '自治区直辖县级行政区划',
])

const provinceName = new Map(provinces.map((province) => [province.code, province.name]))

function shortProvince(name: string) {
  return name
    .replace(/维吾尔自治区|壮族自治区|回族自治区|自治区$/, '')
    .replace(/特别行政区$/, '')
    .replace(/省$/, '')
    .replace(/市$/, '')
}

function buildPlaces(): Place[] {
  const places: Place[] = []
  const seen = new Set<string>()

  function add(place: Place) {
    // Prefer unique display identity (bare name + province) so 乌鲁木齐市 / 乌鲁木齐
    // don't both appear in search results.
    const key = `${bareName(place.name)}\u0000${place.province}`
    if (seen.has(key)) return
    seen.add(key)
    places.push(place)
  }

  for (const province of provinces) {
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

export const places = buildPlaces()

function bareName(name: string) {
  return name.replace(/(特别行政区|自治州|地区|盟|市|区|县)$/, '')
}

type CityAlias = {
  alias: string
  city: string
  province: string
  level: 0 | 1
}

function displayCity(name: string) {
  return name.endsWith('市') ? name.slice(0, -1) : name
}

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

export function searchPlaces(query: string, limit = 8): Place[] {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return []

  const ranked = places
    .map((place) => {
      const name = place.name.toLowerCase()
      const bare = bareName(place.name).toLowerCase()
      const cityLike = /(市|自治州|特别行政区)$/.test(place.name)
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

  // Dedupe by display name + province (e.g. 乌鲁木齐市 / 乌鲁木齐县 → one row).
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
