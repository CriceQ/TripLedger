/**
 * @file 行程封面卡片（必应风景图 + 本地 SVG 兜底）
 * @description
 * 每张卡展示城市、周期和分币种合计；长按打开编辑或删除。
 * 封面先垫本地 SVG，必应图预加载成功后再淡入。URL 记在模块级 Set：
 * 离开再回到明细时卡片会重挂载，缓存图片常常跳过 onLoad，仍要直接显示照片。
 * 改名或删除失败只 toast，弹窗留着，busy 一定在 finally 里放开。
 */
import { useEffect, useMemo, useState } from 'react'
import type { Expense } from '../types'
import { CURRENCIES } from '../types'
import ActionSheet from './ActionSheet'
import CenterModal from './CenterModal'
import { useLongPress } from '../hooks/useLongPress'
import { showToast } from './Toast'
import WheelSelect from './WheelSelect'

type TripSource = {
  name: string
  dates: string[]
}

type TripCoversProps = {
  trips: TripSource[]
  expenses: Expense[]
  onSelect: (tripName: string) => void
  onGoEntry?: () => void
  onRenameTrip: (oldName: string, newName: string) => Promise<void>
  onDeleteTrip: (name: string) => Promise<void>
}

/** 本地 SVG 插画，始终垫在必应照片之下，作为离线或加载失败的兜底。 */
const SVG_COVERS = [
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

const lineField =
  'w-full min-w-0 border-b border-[#d4d4cf]/80 bg-transparent px-0 py-1.5 font-light text-[#4a5568] focus:outline-none focus:border-b-gray-400'

/**
 * @description 用行程名字符码求和。同一行程始终落到同一张 SVG，刷新不换图。
 * @param name 行程名
 * @returns 非负整数，再对封面张数取模
 */
function hashTripName(name: string): number {
  let sum = 0
  for (const char of name) sum += char.charCodeAt(0)
  return sum
}

/**
 * @description 去掉年月后缀，再取短城市关键词用于搜图。长城市名先整词匹配，再截 2–3 字。
 * @param tripName 完整行程名
 * @returns 搜图用的短城市词；空名时为「旅行」
 */
function extractCityKeyword(tripName: string): string {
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
function bingScenicUrl(city: string) {
  const q = encodeURIComponent(`${city} 旅游 风景`)
  // 1200×600 缩略图 + c=7（智能裁剪），让 background-size:cover 铺满卡片
  return `https://tse1.mm.bing.net/th?q=${q}&w=1200&h=600&c=7&rs=1`
}

/**
 * @description 按行程名哈希取一张本地 SVG。对张数取模，下标始终落在数组内。
 * @param name 行程名
 * @returns 封面 SVG 路径
 */
function svgCoverFor(name: string) {
  return SVG_COVERS[hashTripName(name) % SVG_COVERS.length]
}

/** 离开再返回明细时 TripCard 会重挂载；已缓存图片常常跳过 onLoad，用这个集合记住已加载 URL，避免封面闪回占位图。 */
const loadedScenicUrls = new Set<string>()

/**
 * @description 预加载必应图。已记录的 URL 直接当成功：缓存图重挂载时常跳过 onLoad。
 * @param src 必应图片地址
 * @returns 加载成功 true；失败 false，调用方继续显示 SVG
 */
function preloadScenic(src: string): Promise<boolean> {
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
function periodFromIso(date: string) {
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
 * @description 拆「城市 + 末尾年月」。对不上整段格式时周期为空，城市仍走清洗。
 * @param name 完整行程名
 * @returns city 为展示城市，period 为末尾年月或空串
 */
function splitTripName(name: string): { city: string; period: string } {
  const match = /^(.*?)(\d{4}年\d{1,2}月)$/.exec(name.trim())
  if (!match) return { city: cleanCityLabel(name), period: '' }
  return { city: cleanCityLabel(match[1]), period: match[2] }
}

/**
 * @description 编辑弹窗回填。能解析则用名称里的年月，否则用今天，避免滚轮空值。
 * @param name 正在编辑的行程名
 * @returns 城市、年、月（月不补零，与滚轮 value 一致）
 */
function parseTripParts(name: string): { city: string; year: string; month: string } {
  const match = /^(.*?)(\d{4})年(\d{1,2})月$/.exec(name.trim())
  const now = new Date()
  if (!match) {
    return {
      city: cleanCityLabel(name),
      // 名称里没有年月时滚轮仍需合法初值
      year: String(now.getFullYear()),
      month: String(now.getMonth() + 1),
    }
  }
  return {
    city: cleanCityLabel(match[1]),
    year: match[2],
    month: String(Number(match[3])),
  }
}

/**
 * @description 按币种累加。预设 CURRENCIES 在前，账本里出现的其它币种追加；缺键按 0。
 * @param expenses 该行程下的账单
 * @returns 按展示顺序排列的币种合计
 */
function currencyTotals(expenses: Expense[]) {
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
function latestDate(dates: string[]) {
  return dates.reduce((latest, date) => (date > latest ? date : latest), '')
}

/**
 * @description 单张行程封面。空行程用虚线卡；有账时叠照片、底部白雾和合计。长按不进明细。
 * @param props.card 已汇总的展示数据
 * @param props.empty 该行程还没有账单
 * @param props.onSelect 短按进入明细
 * @param props.onLongPress 长按打开操作菜单
 * @returns 封面按钮
 */
function TripCard({
  card,
  empty,
  onSelect,
  onLongPress,
}: {
  card: {
    name: string
    city: string
    period: string
    count: number
    totals: { currency: string; amount: number }[]
    hasPending: boolean
  }
  empty: boolean
  onSelect: () => void
  onLongPress: () => void
}) {
  const longPress = useLongPress(onLongPress)
  const primary = card.totals[0]
  const secondary = card.totals.slice(1)
  const cityKeyword = extractCityKeyword(card.name)
  const bingSrc = bingScenicUrl(cityKeyword)
  const svgSrc = svgCoverFor(card.name)
  const [photoReady, setPhotoReady] = useState(() => loadedScenicUrls.has(bingSrc))

  // 切换行程或关键词时重拉封面；cancelled 丢掉过期 Promise，避免慢图盖住新卡
  useEffect(() => {
    let cancelled = false
    if (loadedScenicUrls.has(bingSrc)) {
      setPhotoReady(true)
      return
    }
    setPhotoReady(false)
    void preloadScenic(bingSrc).then((ok) => {
      if (!cancelled) setPhotoReady(ok)
    })
    return () => {
      cancelled = true
    }
  }, [bingSrc])

  if (empty) {
    return (
      <button
        type="button"
        className="relative min-h-[140px] w-full overflow-hidden rounded-2xl border border-dashed border-[#d4d4cf]/60 bg-white text-left opacity-70 shadow-[0_4px_16px_rgba(0,0,0,0.03)] transition-opacity duration-300 active:opacity-60 select-none"
        onPointerDown={longPress.onPointerDown}
        onPointerUp={longPress.onPointerUp}
        onPointerLeave={longPress.onPointerLeave}
        onPointerCancel={longPress.onPointerCancel}
        onClickCapture={(event) => {
          // 长按松手会补一次 click；先吞掉，避免打开菜单同时又进明细
          if (longPress.suppressClickAfterLongPress(event)) return
        }}
        onClick={(event) => {
          if (longPress.suppressClickAfterLongPress(event)) return
          onSelect()
        }}
      >
        <div className="relative z-20 flex h-full min-h-[140px] w-full flex-col justify-between p-5">
          <p className="truncate text-base font-light text-[#4a5568]">{card.city}</p>
          <p className="text-sm font-light text-[#9ca3af]">暂无开销</p>
        </div>
      </button>
    )
  }

  return (
    <button
      type="button"
      className="relative block min-h-[140px] w-full overflow-hidden rounded-2xl border border-white/40 bg-transparent p-0 text-left shadow-[0_4px_18px_rgba(0,0,0,0.08)] transition-opacity duration-300 active:opacity-80 select-none"
      onPointerDown={longPress.onPointerDown}
      onPointerUp={longPress.onPointerUp}
      onPointerLeave={longPress.onPointerLeave}
      onPointerCancel={longPress.onPointerCancel}
      onClickCapture={(event) => {
        // 长按松手会补一次 click；先吞掉，避免打开菜单同时又进明细
        if (longPress.suppressClickAfterLongPress(event)) return
      }}
      onClick={(event) => {
        if (longPress.suppressClickAfterLongPress(event)) return
        onSelect()
      }}
    >
      {/* z-0：全幅照片。URL 在重挂载后仍被记住，返回明细不会丢图 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 bg-cover bg-center bg-no-repeat transition-opacity duration-300"
        style={{
          backgroundImage: `url("${photoReady ? bingSrc : svgSrc}")`,
          // 照片未就绪时改垫 SVG，并降到 0.35，文字仍可读；成功后满不透明
          opacity: photoReady ? 1 : 0.35,
        }}
      />

      {/* z-10：只在底部加白雾，顶部风景保持清晰 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-white/90 via-white/30 to-transparent"
      />

      {/* z-20：文字内容层，盖在照片和雾之上 */}
      <div className="relative z-20 flex h-full min-h-[140px] w-full flex-col justify-between p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 truncate text-base font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
            {card.city}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            {card.hasPending ? (
              <span
                className="pending-dot h-1.5 w-1.5 rounded-full bg-[#e8c4a0]"
                title="含待同步"
                aria-label="含待同步"
              />
            ) : null}
            <p className="rounded-md px-2 py-0.5 text-xs font-light text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
              {card.period || '—'}
            </p>
          </div>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 text-left">
            {primary ? (
              <>
                <p className="flex items-baseline gap-1">
                  <span className="text-xs font-medium tracking-wide text-[#374151]">
                    {primary.currency}
                  </span>
                  {/* 金额固定两位小数，和账单录入精度一致 */}
                  <span className="text-3xl font-medium leading-none tracking-tight tabular-nums text-[#111827]">
                    {primary.amount.toFixed(2)}
                  </span>
                </p>
                {secondary.length > 0 ? (
                  <p className="mt-1 text-xs font-medium text-[#4b5563]">
                    {secondary
                      .map((item) => `${item.currency} ${item.amount.toFixed(2)}`)
                      .join(' · ')}
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
          <span className="shrink-0 text-xs font-medium text-[#4b5563]">查看明细 →</span>
        </div>
      </div>
    </button>
  )
}

/**
 * @description 行程封面列表。无行程时引导去记账；长按后可改名或连同账单删除。
 * @param props.trips 行程名及其日期
 * @param props.expenses 全部账单，内部再按行程名过滤
 * @param props.onSelect 进入该行程明细
 * @param props.onGoEntry 空列表时的「去记账」，不传则不显示按钮
 * @param props.onRenameTrip 确认改名；拒绝时 toast 并保留弹窗
 * @param props.onDeleteTrip 确认删除；拒绝时 toast 并保留弹窗
 * @returns 封面网格，以及编辑、删除确认弹层
 */
export default function TripCovers({
  trips,
  expenses,
  onSelect,
  onGoEntry,
  onRenameTrip,
  onDeleteTrip,
}: TripCoversProps) {
  const [sheetTrip, setSheetTrip] = useState<string | null>(null)
  const [editingTrip, setEditingTrip] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [city, setCity] = useState('')
  const [year, setYear] = useState('')
  const [month, setMonth] = useState('')
  const [busy, setBusy] = useState(false)

  const cards = useMemo(
    () =>
      trips
        .map((trip) => {
          const rows = expenses.filter((expense) => expense.tripName.trim() === trip.name)
          const totals = currencyTotals(rows)
          const hasPending = rows.some((expense) => Boolean(expense.isPending))
          const { city: cityLabel, period } = splitTripName(trip.name)
          const latest = latestDate(
            rows.map((expense) => expense.date).filter(Boolean).length > 0
              ? rows.map((expense) => expense.date)
              : trip.dates,
          )
          return {
            name: trip.name,
            city: cityLabel,
            period: period || periodFromIso(latest),
            count: rows.length,
            totals,
            hasPending,
            latest,
          }
        })
        .sort(
          (a, b) =>
            // 无日期当成 9999-99-99：降序时排到最前，空串不会被当成最早
            (b.latest || '9999-99-99').localeCompare(a.latest || '9999-99-99') ||
            a.name.localeCompare(b.name, 'zh'),
        ),
    [trips, expenses],
  )

  // 未打开删除确认时为 0，文案不会走到「N 笔账单」
  const deleteCount = confirmDelete
    ? expenses.filter((expense) => expense.tripName.trim() === confirmDelete).length
    : 0

  function openEdit(name: string) {
    const parts = parseTripParts(name)
    setCity(parts.city)
    setYear(parts.year)
    setMonth(parts.month)
    setSheetTrip(null)
    setEditingTrip(name)
  }

  async function confirmEdit() {
    // busy 挡住连点：上一次改名还没回来时不再发第二次
    if (!editingTrip || busy) return
    const place = city.trim()
    if (!place) {
      showToast('请输入城市名')
      return
    }
    const next = `${place}${year}年${Number(month)}月`
    setBusy(true)
    try {
      await onRenameTrip(editingTrip, next)
      setEditingTrip(null)
      showToast('行程已更新')
    } catch (error) {
      // 父级拒绝时保留编辑弹窗，只提示原因；非 Error 也要有一句可读文案
      showToast(error instanceof Error ? error.message : '更新失败')
    } finally {
      // 成功失败都解除 busy，否则确认按钮一直禁用
      setBusy(false)
    }
  }

  async function confirmRemove() {
    if (!confirmDelete || busy) return
    setBusy(true)
    try {
      await onDeleteTrip(confirmDelete)
      setConfirmDelete(null)
      showToast('行程已删除')
    } catch (error) {
      // 删除失败保留确认框，方便重试；非 Error 用固定文案
      showToast(error instanceof Error ? error.message : '删除失败')
    } finally {
      setBusy(false)
    }
  }

  // 2020 起共 11 年（到 2030），与新建行程的年份窗口一致
  const yearOptions = Array.from({ length: 11 }, (_, index) => {
    const option = String(2020 + index)
    return { value: option, label: `${option}年` }
  })
  const monthOptions = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: `${index + 1}月`,
  }))

  if (cards.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-5 py-20">
        <p className="text-sm font-light text-[#9ca3af]">还没有行程，快去记下第一笔吧</p>
        {onGoEntry ? (
          <button
            type="button"
            className="min-h-11 text-sm font-light text-[#4a5568]"
            onClick={onGoEntry}
          >
            去记账
          </button>
        ) : null}
      </div>
    )
  }

  return (
    <>
      <div className="relative z-0 grid grid-cols-1 gap-4">
        {cards.map((card) => (
          <TripCard
            key={card.name}
            card={card}
            empty={card.count === 0}
            onSelect={() => onSelect(card.name)}
            onLongPress={() => setSheetTrip(card.name)}
          />
        ))}
      </div>

      <ActionSheet
        open={Boolean(sheetTrip)}
        title={sheetTrip ? splitTripName(sheetTrip).city : undefined}
        onClose={() => setSheetTrip(null)}
        actions={[
          {
            label: '编辑行程',
            onClick: () => {
              if (sheetTrip) openEdit(sheetTrip)
            },
          },
          {
            label: '删除行程',
            danger: true,
            onClick: () => {
              setConfirmDelete(sheetTrip)
              setSheetTrip(null)
            },
          },
        ]}
      />

      <CenterModal
        open={Boolean(editingTrip)}
        title="编辑行程"
        onClose={() => setEditingTrip(null)}
        onConfirm={() => {
          void confirmEdit()
        }}
        confirmDisabled={busy}
      >
        <div className="space-y-5 px-5 pb-2 pt-2">
          <label className="block space-y-1">
            <span className="text-xs font-light text-[#787774]">城市</span>
            <input
              className={lineField}
              type="text"
              value={city}
              onChange={(event) => setCity(event.target.value)}
            />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <div className="min-w-0">
              <span className="mb-1.5 block text-xs font-light text-[#787774]">年份</span>
              <WheelSelect title="选择年份" options={yearOptions} value={year} onChange={setYear} />
            </div>
            <div className="min-w-0">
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
        </div>
      </CenterModal>

      <CenterModal
        open={Boolean(confirmDelete)}
        title="删除行程"
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          void confirmRemove()
        }}
        confirmLabel="删除"
        confirmDisabled={busy}
      >
        <p className="px-5 py-4 text-center text-sm font-light text-[#787774]">
          {deleteCount > 0
            ? `将同时删除该行程下的 ${deleteCount} 笔账单，确定继续？`
            : '确定删除这个空行程吗？'}
        </p>
      </CenterModal>
    </>
  )
}
