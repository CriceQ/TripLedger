/**
 * @file 设置页 · 一键备份 / 恢复
 * @description 拉取结束后必须先关全屏遮罩，再弹保存/分享，否则 ActionSheet 被盖住假死。
 */
import { useCallback, useRef, useState, type ChangeEvent } from 'react'
import { showToast } from '@/components/ui/Toast'
import {
  backupFilename,
  buildBackupPayload,
} from '@/utils/backup/collectBackup'
import {
  parseBackupPayload,
  restoreBackupPayload,
  type RestoreProgress,
} from '@/utils/backup/restoreBackup'
import { shareOrDownloadBackupJson } from '@/utils/backup/shareBackupJson'
import type { BackupPayload } from '@/utils/backup/types'

/** @description 让出一帧，确保遮罩卸载后再挂 ActionSheet */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve())
  })
}

export function useDataBackup() {
  const [exportConfirmOpen, setExportConfirmOpen] = useState(false)
  const [importConfirmOpen, setImportConfirmOpen] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [exportTotal, setExportTotal] = useState(0)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [restoreProgress, setRestoreProgress] = useState(0)
  const [restoreTotal, setRestoreTotal] = useState(0)
  const pendingPayloadRef = useRef<BackupPayload | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const openExportConfirm = useCallback(() => {
    if (exportBusy || restoreOpen) return
    setExportConfirmOpen(true)
  }, [exportBusy, restoreOpen])

  const runExport = useCallback(async () => {
    if (exportBusy || restoreOpen) return
    setExportConfirmOpen(false)
    setExportBusy(true)
    setExportProgress(0)
    setExportTotal(0)
    try {
      const payload = await buildBackupPayload((state) => {
        setExportProgress(state.loaded)
        setExportTotal(state.total)
      })

      // 关键！先关 z-9999 遮罩，否则「保存/分享」ActionSheet(z-50) 点不到
      setExportBusy(false)
      setExportProgress(0)
      setExportTotal(0)
      await nextFrame()
      await nextFrame()

      // 紧凑序列化在主线程即可（Worker 结构化克隆 1 万对象反而更慢/易卡）
      showToast('正在生成备份文件…')
      const text = JSON.stringify(payload)

      const result = await shareOrDownloadBackupJson(text, backupFilename())
      if (result === 'cancelled') {
        showToast('已取消导出')
        return
      }
      showToast(
        `备份完成：${payload.spaces.length} 本账本 · ${payload.expenses.length} 笔账单`,
      )
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '')
      showToast(
        raw.includes('数据拉取失败') || raw.includes('网络')
          ? raw.startsWith('数据拉取失败')
            ? raw
            : '数据拉取失败：网络超时'
          : raw || '导出备份失败',
      )
    } finally {
      setExportBusy(false)
      setExportProgress(0)
      setExportTotal(0)
    }
  }, [exportBusy, restoreOpen])

  const pickImportFile = useCallback(() => {
    if (exportBusy || restoreOpen) return
    fileInputRef.current?.click()
  }, [exportBusy, restoreOpen])

  const onImportFileChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      if (!file.name.toLowerCase().endsWith('.json')) {
        showToast('请选择 .json 备份文件')
        return
      }
      try {
        const text = await file.text()
        const parsed = parseBackupPayload(JSON.parse(text) as unknown)
        pendingPayloadRef.current = parsed
        setImportConfirmOpen(true)
      } catch (error) {
        pendingPayloadRef.current = null
        showToast(error instanceof Error ? error.message : '无法解析备份文件')
      }
    },
    [],
  )

  const runRestore = useCallback(async () => {
    const payload = pendingPayloadRef.current
    if (!payload || restoreOpen) return
    setImportConfirmOpen(false)
    setRestoreOpen(true)
    setRestoreProgress(0)
    setRestoreTotal(
      payload.spaces.length + payload.trips.length + payload.expenses.length,
    )
    try {
      await restoreBackupPayload(payload, (state: RestoreProgress) => {
        setRestoreProgress(state.done)
        setRestoreTotal(state.total)
      })
      pendingPayloadRef.current = null
      showToast('备份已恢复，正在刷新…')
      await new Promise((r) => window.setTimeout(r, 400))
      window.location.reload()
    } catch (error) {
      setRestoreOpen(false)
      setRestoreProgress(0)
      setRestoreTotal(0)
      showToast(error instanceof Error ? error.message : '恢复失败，请重试')
    }
  }, [restoreOpen])

  return {
    exportConfirmOpen,
    setExportConfirmOpen,
    importConfirmOpen,
    setImportConfirmOpen,
    exportBusy,
    exportProgress,
    exportTotal,
    restoreOpen,
    restoreProgress,
    restoreTotal,
    fileInputRef,
    openExportConfirm,
    runExport,
    pickImportFile,
    onImportFileChange,
    runRestore,
    cancelImportConfirm: () => {
      pendingPayloadRef.current = null
      setImportConfirmOpen(false)
    },
  }
}
