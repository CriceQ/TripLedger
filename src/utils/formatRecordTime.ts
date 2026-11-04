/**
 * @file 账单卡片「记账时间」展示格式化
 * @description
 * PocketBase created 可能是 ISO 或「空格分隔」的日期时间；统一解析后按同年/跨年缩短显示。
 */

/**
 * @description 将 PB/ISO 字符串解析为本地 Date；非法则 null
 * @param isoString 原始时间串
 * @returns Date 或 null（防脏数据撑爆 UI）
 */
function parseRecordDate(isoString: string): Date | null {
  const raw = isoString.trim()
  if (!raw) return null
  // 无 T 的 PB 串：用 T 替换空格，让 Date 构造更稳
  const date = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return null
  return date
}

/**
 * @description
 * 智能短格式：同年 `MM-DD HH:mm`，跨年带 `YYYY-`，节省列表横向空间。
 * @param isoString 记录创建时间
 * @param now 可选「现在」，便于单测固定年份
 * @returns 展示串；解析失败返回空串
 */
export function formatRecordTime(isoString: string, now = new Date()): string {
  const date = parseRecordDate(isoString)
  if (!date) return ''

  const currentYear = now.getFullYear()
  const recordYear = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  const mdhm = `${month}-${day} ${hour}:${minute}`

  if (recordYear === currentYear) return mdhm
  return `${recordYear}-${mdhm}`
}
