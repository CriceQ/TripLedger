/**
 * @file 滚轮选择器视觉常量
 * @description 与 @ncdai/react-wheel-picker 配套；改高度时须同步 highlight 带。
 */

/** 覆盖库默认字重/颜色，贴近日系浅色表单 */
export const wheelClassNames = {
  optionItem: '!text-lg !font-normal text-[#1f2937]',
  highlightWrapper:
    'border-y border-[#d4d4cf]/50 bg-[#fafaf8] !font-medium shadow-none',
  highlightItem: 'bg-transparent !text-lg !font-medium text-[#1f2937]',
}

/** 单行选项高度（px），须与高亮条视觉对齐 */
export const WHEEL_ITEM_HEIGHT = 44

/**
 * 可见行数。库要求必须是 4 的倍数，否则布局错位。
 * 12 = 上下各多行缓冲，滚动手感更接近原生滚筒。
 */
export const WHEEL_VISIBLE_COUNT = 12
