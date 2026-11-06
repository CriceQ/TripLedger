/**
 * @file 原生端工作簿落盘 / 分享
 * @description Android 用 FileSharer.save 写入公共「下载」；分享走 FileSharer.share。
 */
import { FileSharer } from '@capgo/capacitor-file-sharer'
import * as XLSX from '@e965/xlsx'
import { showToast } from '@/components/ui/Toast'
import {
  chooseNativeExportAction,
  type NativeExportChoice,
} from '@/components/ui/NativeExportSheet'

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export type NativeWorkbookExportResult = 'saved' | 'shared' | 'cancelled'

async function saveWorkbookToDownloads(
  base64: string,
  filename: string,
): Promise<void> {
  await FileSharer.save({
    filename,
    contentType: XLSX_MIME,
    base64Data: base64,
    android: {
      saveDirectory: 'downloads',
      relativePath: 'Download/拾旅',
    },
  })
  showToast('已保存至手机「下载/拾旅」文件夹')
}

async function shareWorkbook(
  base64: string,
  filename: string,
  labels: { title: string; dialogTitle: string },
): Promise<void> {
  await FileSharer.share({
    filename,
    contentType: XLSX_MIME,
    base64Data: base64,
    title: labels.title,
    text: filename,
    android: { chooserTitle: labels.dialogTitle },
  })
  showToast('已打开系统分享。若只想存到手机，下次请选「保存到本地」')
}

/**
 * @description 原生端：先选保存或分享，再写出 xlsx。取消返回 cancelled。
 */
export async function exportWorkbookOnNative(
  wb: XLSX.WorkBook,
  filename: string,
  labels: { title: string; dialogTitle: string } = {
    title: '导出文件',
    dialogTitle: '导出 Excel',
  },
): Promise<NativeWorkbookExportResult> {
  const choice: NativeExportChoice | null = await chooseNativeExportAction({
    title: labels.title,
  })
  if (!choice) return 'cancelled'

  const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }) as string
  if (choice === 'save') {
    await saveWorkbookToDownloads(base64, filename)
    return 'saved'
  }
  await shareWorkbook(base64, filename, labels)
  return 'shared'
}
