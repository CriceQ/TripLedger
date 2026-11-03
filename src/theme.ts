import type { Category } from './types'

/** Notion / 日系清新 — shared palette */
export const ink = '#37352f'
export const inkMuted = '#787774'
export const inkFaint = '#9b9a97'
export const paper = '#f5f5f4'
export const paperWarm = '#f7f6f3'
export const line = '#e9e9e7'
export const lineFocus = '#a8a29e'
export const action = '#4a5568'

/** Morandi pastels — watercolor accents (use at ~30% opacity on bars). */
export const CATEGORY_COLORS: Record<Category, string> = {
  交通: '#a8c5d4',
  住宿: '#a8c9b8',
  餐饮: '#d4b4c0',
  门票: '#c4b4d4',
  购物: '#d4c4a0',
  其他: '#c4c0bc',
}

/** Same family for summary bars (apply with opacity in UI). */
export const CATEGORY_BAR_COLORS: Record<Category, string> = {
  交通: '#9bb8c8',
  住宿: '#9bbbaa',
  餐饮: '#c8a8b4',
  门票: '#b8a8c8',
  购物: '#c8b894',
  其他: '#b8b4b0',
}

/** Extremely pale watercolor washes keyed by trip keywords. */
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

const DEFAULT_AMBIENT = { from: '#faf7f3', mid: '#fffcf9' }

/** Inline style for trip summary card — wash must stay near-white for ink contrast. */
export function tripAmbientStyle(tripName: string): {
  backgroundImage: string
} {
  const hit =
    TRIP_AMBIENT.find((row) => row.test.test(tripName)) ?? DEFAULT_AMBIENT
  return {
    backgroundImage: `linear-gradient(145deg, ${hit.from} 0%, ${hit.mid} 42%, rgba(255,255,255,0.92) 100%)`,
  }
}

/** Solid ledger card — clean paper on gray ground. */
export const LEDGER_CARD =
  'rounded-2xl border border-[#d4d4cf]/40 bg-white shadow-[0_2px_8px_rgba(0,0,0,0.03)]'

/** Selected category pills — pastel fill + tinted ring. */
export const CATEGORY_PILL_SELECTED: Record<Category, string> = {
  交通: 'border border-sky-200 bg-sky-100 text-sky-700',
  住宿: 'border border-emerald-200 bg-emerald-100 text-emerald-700',
  餐饮: 'border border-pink-200 bg-pink-100 text-pink-700',
  门票: 'border border-purple-200 bg-purple-100 text-purple-700',
  购物: 'border border-amber-200 bg-amber-100 text-amber-700',
  其他: 'border border-gray-300 bg-gray-200 text-gray-700',
}

export const CATEGORY_PILL_IDLE =
  'border border-transparent bg-gray-50 text-[#787774]'

/** Floating white card shell — lifts off warm paper. */
export const CARD_SURFACE =
  'bg-white border border-gray-200/50 shadow-[0_2px_12px_rgba(0,0,0,0.03)]'

export function categoryAccent(category: string): string {
  return CATEGORY_COLORS[category as Category] ?? '#d1d5db'
}
