/**
 * @file 吞掉跳转后的幽灵点击
 * @description
 * 移动端 pointerup 触发路由后，浏览器仍可能在同一坐标补发 click，
 * 打到新页面同位置控件（如备注框）造成穿透聚焦。捕获阶段短时拦截。
 */

/**
 * @description 在 durationMs 内拦截 document 捕获阶段的 click
 */
export function suppressGhostClick(durationMs = 400): void {
  const block = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
  }
  document.addEventListener('click', block, true)
  window.setTimeout(() => {
    document.removeEventListener('click', block, true)
  }, durationMs)
}
