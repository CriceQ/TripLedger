/**
 * @file theme.ts — 拾旅视觉基色
 * @description
 * Notion / 日系清新的共用色板：墨色正文、暖纸背景、莫兰迪淡彩。
 * 类别色在柱状图上大约以 30% 不透明度使用；行程卡的氛围色必须保持近白，才能压住墨色文字。
 */
import type { Category } from '@/types'

/** Notion / 日系清新共用色板：正文、弱化字、纸底、分割线与主操作色。 */
export const ink = '#37352f'
export const inkMuted = '#787774'
export const inkFaint = '#9b9a97'
export const paper = '#f5f5f4'
export const paperWarm = '#f7f6f3'
export const line = '#e9e9e7'
export const lineFocus = '#a8a29e'
export const action = '#4a5568'

/** 莫兰迪淡彩，作类别的水彩强调色。柱状图上请大约以 30% 不透明度使用。 */
export const CATEGORY_COLORS: Record<Category, string> = {
  交通: '#a8c5d4',
  住宿: '#a8c9b8',
  餐饮: '#d4b4c0',
  门票: '#c4b4d4',
  购物: '#d4c4a0',
  其他: '#c4c0bc',
}

/** 与 CATEGORY_COLORS 同一色系、略深一点，给汇总条用。具体透明度由界面叠加。 */
export const CATEGORY_BAR_COLORS: Record<Category, string> = {
  交通: '#9bb8c8',
  住宿: '#9bbbaa',
  餐饮: '#c8a8b4',
  门票: '#b8a8c8',
  购物: '#c8b894',
  其他: '#b8b4b0',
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

/** 实底账本卡片：灰底上的干净白纸。阴影压得很轻，只让卡片微微浮起。 */
export const LEDGER_CARD =
  'rounded-2xl border border-[#d4d4cf]/40 bg-white shadow-[0_2px_8px_rgba(0,0,0,0.03)]'

/** 选中的类别胶囊：淡彩填充加同色相描边。 */
export const CATEGORY_PILL_SELECTED: Record<Category, string> = {
  交通: 'border border-sky-200 bg-sky-100 text-sky-700',
  住宿: 'border border-emerald-200 bg-emerald-100 text-emerald-700',
  餐饮: 'border border-pink-200 bg-pink-100 text-pink-700',
  门票: 'border border-purple-200 bg-purple-100 text-purple-700',
  购物: 'border border-amber-200 bg-amber-100 text-amber-700',
  其他: 'border border-gray-300 bg-gray-200 text-gray-700',
}

/** 未选中的类别胶囊：透明边框，避免选中/未选中切换时布局抖动。 */
export const CATEGORY_PILL_IDLE =
  'border border-transparent bg-gray-50 text-[#787774]'

/** 浮动白卡片外壳：从暖纸背景上抬起来。阴影同样很轻。 */
export const CARD_SURFACE =
  'bg-white border border-gray-200/50 shadow-[0_2px_12px_rgba(0,0,0,0.03)]'

/**
 * @description 取某个类别的强调色。
 * @param category 类别文案。不在预设表里时使用兜底灰。
 * @returns 十六进制颜色。未知类别为 `#d1d5db`，保证色块仍然可见。
 */
export function categoryAccent(category: string): string {
  // 旧数据或手改过的类别不在表内时，不能返回 undefined，否则图表会缺色。
  return CATEGORY_COLORS[category as Category] ?? '#d1d5db'
}
