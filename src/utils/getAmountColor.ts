/**
 * @file 账单金额 → 水彩晕染色值
 * @description
 * 按金额「数值」直观分档（不跨币种折算）。
 * 例如 JPY 3000 会落入 >100 的玫瑰档——已知局限，后续若要按本币再改。
 *
 * 返回实色 hex；卡片用左右双向 radial-gradient 做成纸上水彩晕开。
 */

/**
 * @description 根据金额返回晕染主色（hex）；无色返回 null
 * @param amount 账单金额数值（不折汇）
 * @returns 如 `#fda4af`，或 null（金额 ≤0 / 非法）
 */
export function getAmountColor(amount: number): string | null {
  if (!Number.isFinite(amount) || amount <= 0) return null

  // 以下阈值均按「面额数字」比较，与币种无关
  if (amount > 100) return '#fda4af' // Rose 300 玫瑰红
  if (amount >= 50) return '#86efac' // Green 300 薄荷绿
  if (amount >= 20) return '#fde047' // Yellow 300 暖黄
  if (amount >= 10) return '#7dd3fc' // Sky 300 天空蓝
  if (amount >= 5) return '#d8b4fe' // Purple 300 薰衣草紫
  if (amount >= 1) return '#5eead4' // Teal 300 鼠尾草
  return '#cbd5e1' // Slate 300 浅灰紫（五毛档）
}

/**
 * @description 左右双向水彩径向渐变（左弱右强，中间透气）
 * @param color getAmountColor 返回的 hex；null 则透明
 * @returns 可赋给 style.background 的多层 radial-gradient
 */
export function getAmountWashBackground(color: string | null): string {
  if (!color) return 'transparent'
  // 左上角镜像极淡（约 18%→消散 42%）；右下主晕染保持清透水彩
  const leftWash = `radial-gradient(ellipse 75% 70% at 0% 8%, ${color}2e 0%, ${color}14 26%, transparent 42%)`
  const rightWash = `radial-gradient(ellipse 95% 120% at 100% 78%, ${color}73 0%, ${color}40 38%, ${color}14 58%, transparent 72%)`
  return `${leftWash}, ${rightWash}`
}
