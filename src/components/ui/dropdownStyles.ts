/**
 * @file 下拉面板共用 Tailwind class
 * @description 统一圆角/边框/阴影，避免各 Select 视觉漂移；max-h-60 防止长列表撑破屏。
 */

/** 相对触发器的全宽下拉面板 */
export const DROPDOWN_PANEL =
  'absolute top-full left-0 z-50 mt-1 max-h-60 w-full min-w-[120px] overflow-y-auto rounded-xl border border-[#d4d4cf]/50 bg-white py-1 shadow-md scrollbar-hide'

/**
 * 窄触发器（如币种代码）：不定宽，按内容收缩；
 * min-w-[120px] 保证可点区域够大。
 */
export const DROPDOWN_PANEL_COMPACT =
  'absolute top-full left-0 z-50 mt-1 max-h-60 min-w-[120px] overflow-y-auto rounded-xl border border-[#d4d4cf]/50 bg-white py-1 shadow-md scrollbar-hide'

/** 行尾字段：右对齐展开，避免贴右屏被裁切 */
export const DROPDOWN_PANEL_END =
  'absolute top-full right-0 left-auto z-50 mt-1 max-h-60 w-full min-w-[120px] overflow-y-auto rounded-xl border border-[#d4d4cf]/50 bg-white py-1 shadow-md scrollbar-hide'
