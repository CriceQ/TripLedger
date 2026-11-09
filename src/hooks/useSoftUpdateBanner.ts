/**
 * @file 进入主界面后的延迟静默更新检测
 * @description 启动硬门闸通过后 2s 再查；仅顶部横幅，不阻断使用。
 */
import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useState } from 'react'
import { needsForcedServerConfig } from '@/api/pocketbase'
import { showToast } from '@/components/ui/Toast'
import {
  type AppReleaseInfo,
  checkForAppUpdate,
  openIosUpdate,
  openSystemApkDownload,
} from '@/lib/appUpdate'
import { checkServerVersionMatch } from '@/lib/serverVersion'

const SOFT_DELAY_MS = 2000

type Args = {
  /** 启动校验已放行，且已进入主界面（非引导） */
  enabled: boolean
}

/**
 * @description 主界面静默检查：同主版本落后服务端，或发布清单有新包时出横幅
 */
export function useSoftUpdateBanner({ enabled }: Args) {
  const [visible, setVisible] = useState(false)
  const [versionLabel, setVersionLabel] = useState('')
  const [updateInfo, setUpdateInfo] = useState<AppReleaseInfo | null>(null)
  const [busy, setBusy] = useState(false)

  const runSoftCheck = useCallback(async () => {
    if (needsForcedServerConfig()) return
    try {
      const handshake = await checkServerVersionMatch()
      // 同主版本偏旧：可继续用，仅顶部提示去更新 APK
      if (handshake.status === 'client_older_soft') {
        setVersionLabel(`v${handshake.serverVersion || handshake.clientVersion}`)
        setVisible(true)
        try {
          const update = await checkForAppUpdate()
          setUpdateInfo(update.status === 'available' ? update.latest : null)
        } catch {
          setUpdateInfo(null)
        }
        return
      }
      const update = await checkForAppUpdate()
      if (update.status !== 'available') return
      setUpdateInfo(update.latest)
      setVersionLabel(`v${update.latest.version}`)
      setVisible(true)
    } catch {
      // 静默失败：不打扰离线使用
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    const timer = window.setTimeout(() => {
      void runSoftCheck()
    }, SOFT_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [enabled, runSoftCheck])

  function dismiss() {
    setVisible(false)
  }

  async function onUpdate() {
    setBusy(true)
    try {
      let info = updateInfo
      if (!info) {
        const update = await checkForAppUpdate()
        if (update.status !== 'available') {
          showToast('暂未获取到安装包地址，请稍后在设置中检查更新')
          return
        }
        info = update.latest
        setUpdateInfo(info)
      }
      if (Capacitor.getPlatform() === 'ios') {
        await openIosUpdate(info.iosUrl)
        return
      }
      if (Capacitor.getPlatform() !== 'android' || !info.apkUrl) {
        showToast('请在手机 App 中更新，或手动安装新版 APK')
        return
      }
      await openSystemApkDownload(info.apkUrl)
      showToast('已交给系统下载，完成后请点击通知安装')
      setVisible(false)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '更新失败')
    } finally {
      setBusy(false)
    }
  }

  return {
    visible,
    versionLabel,
    busy,
    onUpdate,
    dismiss,
  }
}
