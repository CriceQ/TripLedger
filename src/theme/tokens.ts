/**
 * @file 日系极简色票（JS 侧）
 * @description 图表 / SVG / Canvas 等无法写 Tailwind class 时使用；与 index.css @theme 对齐。
 */
export const theme = {
  ink: '#4a5568',
  inkDeep: '#1e293b',
  inkSoft: '#64748b',
  inkBody: '#37352f',
  mute: '#94a3b8',
  muteSoft: '#9ca3af',
  muteWarm: '#787774',
  muteWarmSoft: '#c4c0ba',
  paper: '#fafaf8',
  canvas: '#f5f5f4',
  hairline: '#d4d4cf',
  line: '#e2e8f0',
  lineSoft: '#f1f5f9',
} as const

export type ThemeToken = keyof typeof theme
