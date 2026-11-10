/**
 * @file theme.ts — 拾旅视觉基色
 * @description
 * Notion / 日系清新的共用色板：墨色正文、暖纸背景、莫兰迪淡彩。
 * 类别色在柱状图上大约以 30% 不透明度使用；行程卡的氛围色必须保持近白，才能压住墨色文字。
 */
import type { Category } from '@/types'

/** Notion / 日系清新共用色板：与 index.css @theme / theme/tokens 对齐。 */
export const ink = '#37352f'
export const inkMuted = '#787774'
export const inkFaint = '#9b9a97'
export const paper = '#f5f5f4'
export const paperWarm = '#f7f6f3'
export const line = '#e9e9e7'
export const lineFocus = '#a8a29e'
/** 主操作 / 强调（UI token: ink） */
export const action = '#4a5568'

/** 莫兰迪马卡龙（*-200）：水彩淡彩，作类别点/氛围色。 */
export const CATEGORY_COLORS: Record<Category, string> = {
  交通: '#bae6fd', // Sky 200
  住宿: '#bbf7d0', // Green 200
  餐饮: '#fecdd3', // Rose 200
  门票: '#e9d5ff', // Purple 200
  购物: '#fef08a', // Yellow 200
  其他: '#e2e8f0', // Slate 200
  工资: '#bbf7d0', // Green 200
  奖金: '#fde68a', // Amber 200
  红包: '#fecdd3', // Rose 200
  理财: '#bae6fd', // Sky 200
  退款: '#c7d2fe', // Indigo 200
}

/** 图表切片/节点：与 CATEGORY_COLORS 同系，降饱和避免糖果感。 */
export const CATEGORY_BAR_COLORS: Record<Category, string> = {
  交通: '#bae6fd',
  住宿: '#bbf7d0',
  餐饮: '#fecdd3',
  门票: '#e9d5ff',
  购物: '#fef08a',
  其他: '#e2e8f0',
  工资: '#86efac',
  奖金: '#fcd34d',
  红包: '#fda4af',
  理财: '#7dd3fc',
  退款: '#a5b4fc',
}

/**
 * 极淡的水彩氛围，按行程名关键字取色。
 * 只做气氛，饱和度压得很低，避免盖过卡片上的墨色正文。
 */
const TRIP_AMBIENT: { test: RegExp; from: string; mid: string }[] = [
  { test: /京都|枫|大阪|东京|奈良|日本/, from: '#fff6f2', mid: '#fffaf8' },
  { test: /杭州|西湖|苏杭|苏州/, from: '#f3f9f6', mid: '#f8fcfa' },
  { test: /乌鲁木齐|新疆|天山|喀什/, from: '#f1f7fb', mid: '#f7fbfd' },
  { test: /厦门|鼓浪屿|海岛|三亚|青岛|大连/, from: '#f0f8fc', mid: '#f7fbfd' },
  { test: /成都|重庆|宽窄|火锅/, from: '#fff8f1', mid: '#fffcf8' },
  { test: /上海|魔都/, from: '#f4f5f9', mid: '#f9fafc' },
  { test: /资兴|东江|郴州/, from: '#f2f8f5', mid: '#f8fcfa' },
  { test: /桂林|阳朔|漓江/, from: '#f2f8f6', mid: '#f8fcfa' },
]

/** 没有关键字命中时的暖白，仍然近白，保证和墨色的对比。 */
const DEFAULT_AMBIENT = { from: '#faf7f3', mid: '#fffcf9' }

/**
 * @description 行程汇总卡的行内样式。按行程名铺一层近白淡彩；未命中关键字时用默认暖白。淡彩必须保持近白，才能维持墨色正文的对比度。
 * @param tripName 行程名称，用关键字匹配地域氛围（如「杭州」「京都」）。
 * @returns 只含 backgroundImage 的样式对象。
 */
export function tripAmbientStyle(tripName: string): {
  backgroundImage: string
} {
  const hit =
    TRIP_AMBIENT.find((row) => row.test.test(tripName)) ?? DEFAULT_AMBIENT
  // 145° 斜向铺开；42% 处交到中间色，末端 92% 白把淡彩压回近白，避免水彩淹没文字。
  return {
    backgroundImage: `linear-gradient(145deg, ${hit.from} 0%, ${hit.mid} 42%, rgba(255,255,255,0.92) 100%)`,
  }
}

/** 实底账本卡片：暖白信纸底 + 极细描边，与明细卡同一套纸感。 */
export const LEDGER_CARD =
  'rounded-2xl border border-black/[0.03] bg-paper shadow-[0_2px_8px_rgba(0,0,0,0.03)]'

/** 浮动白卡片外壳：柔和弥散阴影，从纸底抬起。 */
export const CARD_SURFACE =
  'bg-white border border-hairline/30 shadow-[0_8px_30px_rgba(0,0,0,0.04)]'

/**
 * @description 取某个类别的强调色。
 * @param category 类别文案。不在预设表里时使用兜底灰。
 * @returns 十六进制颜色。未知类别为 `#d1d5db`，保证色块仍然可见。
 */
export function categoryAccent(category: string): string {
  // 旧数据或手改过的类别不在表内时，不能返回 undefined，否则图表会缺色。
  return CATEGORY_COLORS[category as Category] ?? '#d1d5db'
}

/**
 * @description 图表用莫兰迪马卡龙色（与 CATEGORY_BAR_COLORS 同系）
 * @param category 类别文案
 * @returns 如 `#bae6fd`
 */
export function getCategoryColor(category: string): string {
  return CATEGORY_BAR_COLORS[category as Category] ?? '#e2e8f0'
}
