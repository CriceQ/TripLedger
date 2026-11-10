/**
 * @file 行程汇总卡片截图分享
 * @description html-to-image 截取 → 预览确认 → 原生写缓存 Share / 浏览器分享或下载。
 */
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { toPng } from 'html-to-image'
import { lightImpact } from '@/utils/haptics'

function filenameStamp() {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`
}

/**
 * @description 截取汇总卡片 DOM，返回 PNG data URL（不含分享）
 */
export async function captureSummaryCardElement(element: HTMLElement): Promise<string> {
  // 等按压缩放复位后再截，避免海报带着 scale
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })

  const dataUrl = await toPng(element, {
    quality: 1,
    pixelRatio: 2,
    backgroundColor: '#fafaf8', // theme.paper
    cacheBust: true,
    style: {
      transform: 'scale(1)',
      margin: '0',
      padding: '20px',
    },
  })

  if (!dataUrl.includes(',')) throw new Error('截图失败')
  return dataUrl
}

/**
 * @description 将已生成的 data URL 调起系统分享或下载
 */
export async function shareSummaryImageDataUrl(dataUrl: string): Promise<void> {
  const base64 = dataUrl.split(',')[1]
  if (!base64) throw new Error('图片无效')

  const filename = `拾旅_行程汇总_${filenameStamp()}.png`

  if (Capacitor.isNativePlatform()) {
    const written = await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache,
    })
    await Share.share({
      title: '行程汇总',
      text: '拾旅 · 行程支出汇总',
      url: written.uri,
      dialogTitle: '分享汇总卡片',
    })
    return
  }

  const res = await fetch(dataUrl)
  const blob = await res.blob()
  const file = new File([blob], filename, { type: 'image/png' })

  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    await navigator.share({
      files: [file],
      title: '行程汇总',
      text: '拾旅 · 行程支出汇总',
    })
    return
  }

  const link = document.createElement('a')
  link.href = dataUrl
  link.download = filename
  link.click()
}

/** @description 轻震动；走全局触感开关（与数字键盘同一闸门） */
export function lightHaptic() {
  void lightImpact()
}
