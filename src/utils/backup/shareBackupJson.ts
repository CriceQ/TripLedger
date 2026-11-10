/**
 * @file 备份 JSON 落盘 / 分享
 * @description
 * 先弹出保存/分享选择（调用方须先关掉全屏遮罩，否则 z-9999 会盖住 ActionSheet）。
 * base64 走 FileReader，避免万级记录手工拼字符串卡死。
 */
import { Capacitor } from '@capacitor/core'
import { FileSharer } from '@capgo/capacitor-file-sharer'
import {
  chooseNativeExportAction,
  type NativeExportChoice,
} from '@/components/ui/NativeExportSheet'
import { showToast } from '@/components/ui/Toast'

const JSON_MIME = 'application/json'

/** @description Blob → base64（去掉 data URL 前缀） */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(new Error('备份文件编码失败'))
    reader.readAsDataURL(blob)
  })
}

export type BackupShareResult = 'saved' | 'shared' | 'downloaded' | 'cancelled'

/**
 * @description 原生保存/分享，或 Web 触发下载。
 */
export async function shareOrDownloadBackupJson(
  jsonText: string,
  filename: string,
): Promise<BackupShareResult> {
  if (Capacitor.isNativePlatform()) {
    // 必须在无全屏遮罩时调用，否则 ActionSheet(z-50) 被挡住
    const choice: NativeExportChoice | null = await chooseNativeExportAction({
      title: '导出完整备份',
    })
    if (!choice) return 'cancelled'

    showToast(choice === 'save' ? '正在写入备份文件…' : '正在准备分享…')
    const blob = new Blob([jsonText], { type: `${JSON_MIME};charset=utf-8` })
    const base64 = await blobToBase64(blob)

    if (choice === 'save') {
      await FileSharer.save({
        filename,
        contentType: JSON_MIME,
        base64Data: base64,
        android: {
          saveDirectory: 'downloads',
          relativePath: 'Download/拾旅',
        },
      })
      showToast('备份已保存至「下载/拾旅」')
      return 'saved'
    }

    await FileSharer.share({
      filename,
      contentType: JSON_MIME,
      base64Data: base64,
      title: '拾旅完整备份',
      text: filename,
      android: { chooserTitle: '分享备份文件' },
    })
    showToast('已打开系统分享')
    return 'shared'
  }

  const blob = new Blob([jsonText], { type: `${JSON_MIME};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
  showToast('备份已开始下载')
  return 'downloaded'
}
