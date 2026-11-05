/**
 * @file 行程胶囊条（横滑选择 / 搜索 / 新建）
 * @description
 * 行程名是「城市 + YYYY年M月」。胶囊永远只显示城市；同城多个行程时点选弹出年月列表，
 * 避免把标签撑长。选中后只改 currentTrip，记一笔草稿其它字段保留。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { searchPlaces } from '@/data/cities'
import CenterModal from '@/components/ui/CenterModal'
import { DROPDOWN_PANEL } from '@/components/ui/dropdownStyles'
import { showToast } from '@/components/ui/Toast'
import WheelSelect from '@/components/ui/WheelSelect'
import { registerModalDismiss } from '@/hooks/modalDismissGate'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency } from '@/hooks/useFx'
import { currencyLabel } from '@/utils/currencyDisplay'
import { compareTripNamesByPeriodDesc } from '@/utils/tripCover'

const lineField =
  'w-full min-w-0 border-b border-[#d4d4cf]/80 bg-transparent px-0 py-1.5 font-light text-[#4a5568] focus:outline-none focus:border-b-gray-400'

type TripPillsProps = {
  trips: readonly string[]
  value: string | null
  onChange: (name: string) => void
  onCreateTrip?: (name: string, budget?: number | null) => void
}

/** @description 预算输入：空 → null；非法 → 抛给调用方用 toast */
function parseBudgetInput(raw: string): number | null | 'invalid' {
  const text = raw.trim()
  if (!text) return null
  const n = Number(text.replace(/,/g, ''))
  if (!Number.isFinite(n) || n < 0) return 'invalid'
  if (n === 0) return null
  return n
}

/**
 * @description 胶囊和搜索结果只展示城市：剥掉末尾年月和多余分隔。剥完为空则退回原名，避免空白按钮。
 * @param name 完整行程名
 * @returns 城市侧文案；清洗后为空时仍是原名
 */
function tripCityLabel(name: string) {
  return (
    name
      .replace(/(\d{4}年\d{1,2}月)$/, '')
      .replace(/\|+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || name // 全是分隔符时仍显示原名
  )
}

/** @description 从完整行程名取出「YYYY年M月」；没有年月后缀则 null */
function tripPeriodLabel(name: string): string | null {
  const match = name.trim().match(/(\d{4}年\d{1,2}月)$/)
  return match?.[1] ?? null
}

/** @description 同城行程列表；按名称年月倒序（最新在前） */
function tripsForCity(trips: readonly string[], city: string): string[] {
  return trips
    .filter((name) => tripCityLabel(name) === city)
    .sort(compareTripNamesByPeriodDesc)
}

/**
 * @description 弹窗/搜索里的区分文案：优先年月；同城同月冲突则回退全名。
 */
function tripPickLabel(tripName: string, siblings: readonly string[]): string {
  const period = tripPeriodLabel(tripName)
  if (!period) return tripName
  const samePeriod = siblings.filter((name) => tripPeriodLabel(name) === period)
  if (samePeriod.length > 1) return tripName
  return period
}

/**
 * @description 新建弹窗的默认年月，取打开当时的本地今天，而不是写死某年。
 * @returns 未补零的年、月字符串，与滚轮 option.value 一致
 */
function currentYearMonth() {
  const now = new Date()
  return { year: String(now.getFullYear()), month: String(now.getMonth() + 1) }
}

/**
 * @description 去掉行政区后缀，行程名用短城市名，避免「杭州市2026年11月」过长。
 * @param name 用户输入或联想里的地名
 * @returns 去掉末尾行政区后的名字；对不上后缀则原样返回
 */
function bareCityName(name: string) {
  // 长后缀在前：先匹配「特别行政区」，否则「区」会把「香港特别行政区」切坏
  return name.replace(/(特别行政区|自治州|地区|盟|市|区|县)$/, '')
}

/** @description 搜索图标。胶囊旁圆形按钮默认约 18px。 */
function SearchIcon({ className = 'h-[1.125rem] w-[1.125rem]' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16.5 16.5 20 20" strokeLinecap="round" />
    </svg>
  )
}

/** @description 新建加号图标，与搜索同尺寸同描边。 */
function PlusIcon({ className = 'h-[1.125rem] w-[1.125rem]' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

/** @description 搜索框右侧关闭（X），略小于放大镜以免抢视觉。 */
function CloseIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

/**
 * @description 行程胶囊。搜索只过滤已有行程；新建把「城市+年+月」拼成名字后选中。
 * @param props.trips 当前账本的行程名
 * @param props.value 选中的行程名，null 表示都未选
 * @param props.onChange 点选或新建成功后的选中回调
 * @param props.onCreateTrip 可选。未传时仍 onChange，只是不通知父级落库
 * @returns 横滑胶囊或搜索框，以及新建行程弹窗
 */
export default function TripPills({ trips, value, onChange, onCreateTrip }: TripPillsProps) {
  const currencyMode = useCurrencyDisplayMode()
  const baseCurrency = useBaseCurrency()
  const budgetUnit = currencyLabel(baseCurrency, currencyMode)
  const [creating, setCreating] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [city, setCity] = useState('')
  const [cityOpen, setCityOpen] = useState(false)
  const [budgetText, setBudgetText] = useState('')
  const [year, setYear] = useState(() => currentYearMonth().year)
  const [month, setMonth] = useState(() => currentYearMonth().month)
  /** 同城多行程时的选择弹窗：存城市名 */
  const [pickCity, setPickCity] = useState<string | null>(null)
  const cityRef = useRef<HTMLDivElement>(null)
  const searchWrapRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const selectedRef = useRef<HTMLButtonElement>(null)
  // 联想层关闭时不查表，下拉随空数组卸掉
  const cityMatches = cityOpen ? searchPlaces(city) : []
  const queryTrimmed = query.trim()
  const dropdownOpen = searchOpen && queryTrimmed.length > 0
  const pickOpen = Boolean(pickCity)
  const pickSiblings = useMemo(
    () => (pickCity ? tripsForCity(trips, pickCity) : []),
    [trips, pickCity],
  )

  /** 城市 → 同城行程数，用于胶囊旁极小「·」提示 */
  const cityCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const name of trips) {
      const key = tripCityLabel(name)
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return map
  }, [trips])

  /**
   * 顶部胶囊强制按城市去重：同城多个行程（如珠海6月/10月）只出一个「珠海」标签。
   * 顺序跟随 trips 里该城市首次出现的位置。
   */
  const uniqueCityPills = useMemo(() => {
    const seen = new Set<string>()
    const cities: string[] = []
    for (const name of trips) {
      const city = tripCityLabel(name)
      if (seen.has(city)) continue
      seen.add(city)
      cities.push(city)
    }
    return cities
  }, [trips])

  const filteredTrips = useMemo(() => {
    const q = queryTrimmed.toLowerCase()
    // 空关键字不做过滤；下拉另由 dropdownOpen 控制，避免一聚焦就铺全表
    if (!q) return trips
    return trips.filter((name) => {
      const label = tripCityLabel(name).toLowerCase()
      return label.includes(q) || name.toLowerCase().includes(q)
    })
  }, [trips, queryTrimmed])

  // 搜索框或结果层打开时不滚动，否则会把正在看的列表拽走；平时把选中胶囊滚进可视区
  useEffect(() => {
    if (searchOpen || dropdownOpen) return
    selectedRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' })
  }, [value, searchOpen, dropdownOpen])

  /** 清空关键词并收起搜索，恢复顶部行程胶囊 */
  function closeSearch() {
    setQuery('')
    setSearchOpen(false)
  }

  // 打开即聚焦。点搜索区域外清空并收起，避免半截关键字留在胶囊条上
  useEffect(() => {
    if (!searchOpen) return
    searchInputRef.current?.focus()
    function onPointerDown(event: MouseEvent) {
      if (!searchWrapRef.current?.contains(event.target as Node)) {
        closeSearch()
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [searchOpen])

  // 物理返回 / 侧滑：优先收起搜索框，不触发「再按一次退出」
  useEffect(() => {
    if (!searchOpen) return
    return registerModalDismiss(closeSearch)
  }, [searchOpen])

  // 点城市输入框外只收起联想，已输入的城市名留给确认
  useEffect(() => {
    if (!cityOpen) return
    function onPointerDown(event: MouseEvent) {
      if (!cityRef.current?.contains(event.target as Node)) setCityOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [cityOpen])

  function selectTrip(name: string, { toast = true }: { toast?: boolean } = {}) {
    const next = name.trim()
    if (!next) return
    const changed = next !== (value ?? '').trim()
    onChange(next)
    closeSearch()
    setPickCity(null)
    if (!toast || !changed) return
    const cityLabel = tripCityLabel(next)
    const period = tripPeriodLabel(next)
    showToast(period ? `已切换至「${cityLabel} · ${period}」` : `已切换至「${cityLabel}」`)
  }

  /**
   * 点城市胶囊：同城仅 1 条直接切；≥2 条打开年月选择，避免误切到错误月份。
   */
  function handleCityPillClick(cityLabel: string) {
    const siblings = tripsForCity(trips, cityLabel)
    if (siblings.length <= 1) {
      selectTrip(siblings[0] ?? cityLabel)
      return
    }
    setPickCity(cityLabel)
  }

  function openCreate() {
    const current = currentYearMonth()
    setYear(current.year)
    setMonth(current.month)
    setCity('')
    setBudgetText('')
    setCityOpen(false)
    setCreating(true)
  }

  function closeCreate() {
    setCreating(false)
    setCity('')
    setBudgetText('')
    setCityOpen(false)
  }

  function confirmCreate() {
    const place = bareCityName(city.trim())
    // 只剩后缀或空白时不拼名字，否则会得到「2026年11月」这种没有城市的行程
    if (!place) {
      showToast('请输入城市名')
      return
    }
    const budget = parseBudgetInput(budgetText)
    if (budget === 'invalid') {
      showToast('请输入有效的预算金额')
      return
    }
    const name = `${place}${year}年${Number(month)}月`
    onCreateTrip?.(name, budget) // 父组件未传创建回调时只切换选中，不报错
    closeCreate()
    selectTrip(name)
  }

  // 2020 起共 11 年（到 2030）：覆盖已有行程并留一点未来，滚轮不无限拉长
  const yearOptions = Array.from({ length: 11 }, (_, index) => {
    const option = String(2020 + index)
    return { value: option, label: `${option}年` }
  })
  const monthOptions = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: `${index + 1}月`,
  }))

  const pillBase =
    'shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition-colors duration-200'
  // 白底圆钮 + 轻阴影，与选中行程胶囊同语汇，一眼可点
  const iconBtn =
    'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#64748b] shadow-[0_2px_8px_rgba(0,0,0,0.04)] transition-[transform,background-color] active:scale-95 active:bg-gray-50'

  return (
    <>
      <div ref={searchWrapRef} className="relative">
        {searchOpen ? (
          <>
            <div className="relative block">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-center text-[#9ca3af]">
                <SearchIcon />
              </span>
              <input
                ref={searchInputRef}
                className="h-9 w-full min-w-0 rounded-full border border-[#d4d4cf]/80 bg-white/70 py-0 pl-10 pr-10 text-sm font-light leading-none text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400"
                type="text"
                inputMode="search"
                enterKeyHint="search"
                placeholder="搜索行程"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    closeSearch()
                  }
                }}
              />
              <button
                type="button"
                aria-label="取消搜索"
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#94a3b8] transition-colors active:text-[#64748b]"
                onClick={closeSearch}
              >
                <CloseIcon />
              </button>
            </div>
            {dropdownOpen ? (
              <div className={DROPDOWN_PANEL}>
                {filteredTrips.length === 0 ? (
                  <p className="px-3 py-3 text-xs font-light text-[#9ca3af]">没有匹配的行程</p>
                ) : (
                  filteredTrips.map((name) => {
                    const selected = name === value
                    const cityLabel = tripCityLabel(name)
                    const siblings = tripsForCity(trips, cityLabel)
                    const period = tripPickLabel(name, siblings)
                    return (
                      <button
                        key={name}
                        type="button"
                        className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-sm font-light ${
                          selected ? 'bg-[#4a5568]/5 text-[#4a5568]' : 'text-[#4a5568]'
                        }`}
                        onMouseDown={(event) => {
                          // 早于 input blur；preventDefault 保住焦点，否则下拉在 click 前被卸掉
                          event.preventDefault()
                          selectTrip(name)
                        }}
                      >
                        <span className="truncate">{cityLabel}</span>
                        {period !== cityLabel ? (
                          <span className="shrink-0 text-xs font-light text-[#9ca3af]">
                            {period}
                          </span>
                        ) : null}
                      </button>
                    )
                  })
                )}
              </div>
            ) : null}
          </>
        ) : (
          <div className="flex items-center gap-2">
            {/* 滚动区与右侧按钮物理隔离，标签不会滑到搜索/加号下面 */}
            <div className="scrollbar-hide min-w-0 flex-1 overflow-x-auto py-0.5">
              <div className="flex w-max items-center gap-1.5">
                {uniqueCityPills.map((cityLabel) => {
                  const selected = value != null && tripCityLabel(value) === cityLabel
                  const multi = (cityCounts.get(cityLabel) ?? 0) > 1
                  return (
                    <button
                      key={cityLabel}
                      ref={selected ? selectedRef : undefined}
                      type="button"
                      className={`${pillBase} ${
                        selected
                          ? 'bg-white font-semibold text-[#1e293b] shadow-[0_2px_8px_rgba(0,0,0,0.05)]'
                          : 'bg-[#f3f4f6] font-light text-[#7a8a9e] shadow-none'
                      }`}
                      onClick={() => handleCityPillClick(cityLabel)}
                    >
                      {cityLabel}
                      {multi ? (
                        <span className="ml-0.5 font-light text-[#cbd5e1]" aria-hidden="true">
                          ·
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="relative flex shrink-0 items-center gap-2.5 self-center pl-1">
              <div
                className="pointer-events-none absolute inset-y-0 -left-5 w-5 bg-gradient-to-l from-[#f5f5f4] to-transparent"
                aria-hidden
              />
              <button
                type="button"
                aria-label="搜索行程"
                className={iconBtn}
                onClick={() => setSearchOpen(true)}
              >
                <SearchIcon />
              </button>
              <button
                type="button"
                aria-label="新建行程"
                className={iconBtn}
                onClick={openCreate}
              >
                <PlusIcon />
              </button>
            </div>
          </div>
        )}
      </div>

      <CenterModal
        open={pickOpen}
        title="选择本次记账的行程"
        onClose={() => setPickCity(null)}
        showFooter={false}
      >
        <div className="px-2 pb-3 pt-1">
          {pickCity ? (
            <div className="mb-3 flex justify-center px-3">
              <span className="rounded-full bg-[#e8eef5] px-4 py-1.5 text-xl font-semibold tracking-wide text-[#1e293b]">
                {pickCity}
              </span>
            </div>
          ) : null}
          <ul className="divide-y divide-gray-100">
            {pickSiblings.map((name) => {
              const selected = name === value
              const label = tripPickLabel(name, pickSiblings)
              return (
                <li key={name}>
                  <button
                    type="button"
                    className={`flex w-full items-center justify-between gap-3 px-3 py-3 text-left text-sm text-[#1e293b] active:bg-gray-50 ${
                      selected ? 'bg-[#4a5568]/5 font-medium' : 'font-light'
                    }`}
                    onClick={() => selectTrip(name)}
                  >
                    <span className="truncate">{label}</span>
                    {selected ? (
                      <span className="shrink-0 text-xs font-light text-[#94a3b8]">当前</span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </CenterModal>

      <CenterModal
        open={creating}
        title="新建行程"
        onClose={closeCreate}
        onConfirm={confirmCreate}
        overflowVisible
      >
        <div className="px-5 pb-2 pt-2">
          <div ref={cityRef} className="relative z-20">
            <span className="mb-1.5 block text-xs font-light text-[#787774]">城市</span>
            <input
              className={lineField}
              type="text"
              placeholder="城市名"
              value={city}
              autoFocus
              onChange={(event) => {
                setCity(event.target.value)
                setCityOpen(true)
              }}
              onFocus={() => setCityOpen(true)}
              onKeyDown={(event) => {
                // 单行输入的 Enter 不确认弹窗，避免城市还没从联想里选定就提交
                if (event.key !== 'Enter') return
                event.preventDefault()
              }}
            />
            {cityMatches.length > 0 ? (
              <div className={DROPDOWN_PANEL}>
                {[
                  ...new Map(
                    cityMatches.map((place) => {
                      const label = bareCityName(place.name)
                      // \u0000 拼进 key：同名不同省仍分开，同省同名只留一条
                      return [`${label}\u0000${place.province}`, { place, label }] as const
                    }),
                  ).values(),
                ].map(({ place, label }) => {
                  const selected = label === city || place.name === city
                  return (
                    <button
                      key={`${label}-${place.province}-${place.code}`}
                      type="button"
                      className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-base font-light ${
                        selected ? 'text-[#37352f]' : 'text-[#787774]'
                      }`}
                      onMouseDown={(event) => {
                        // 早于输入框 blur，否则联想层先卸掉，click 点空
                        event.preventDefault()
                      }}
                      onClick={() => {
                        setCity(label)
                        setCityOpen(false)
                      }}
                    >
                      <span className="truncate">{label}</span>
                      <span className="shrink-0 text-xs font-light text-[#9ca3af]">
                        {place.province}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>
          <div className="relative z-10 mt-5 grid grid-cols-2 gap-4">
            <div className="block min-w-0">
              <span className="mb-1.5 block text-xs font-light text-[#787774]">年份</span>
              <WheelSelect title="选择年份" options={yearOptions} value={year} onChange={setYear} />
            </div>
            <div className="block min-w-0">
              <span className="mb-1.5 block text-xs font-light text-[#787774]">月份</span>
              <WheelSelect
                title="选择月份"
                options={monthOptions}
                value={month}
                onChange={setMonth}
                infinite
              />
            </div>
          </div>
          <label className="relative z-0 mt-5 block">
            <span className="mb-1.5 block text-xs font-light text-[#787774]">
              行程预算（选填 · {budgetUnit}）
            </span>
            <div className="relative">
              <input
                className={`${lineField} pr-12`}
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                placeholder="按基准币种填写"
                value={budgetText}
                onChange={(event) => setBudgetText(event.target.value)}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1.5 right-0 text-sm font-light tabular-nums text-[#94a3b8]"
              >
                {budgetUnit}
              </span>
            </div>
          </label>
        </div>
      </CenterModal>
    </>
  )
}
