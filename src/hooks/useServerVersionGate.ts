/**
 * @file 启动 / 换服务器时的版本握手门闸
 * @description 未配置服务器时跳过；不一致则挡住主流程。App 偏旧走系统更新下载。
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
import {
  checkServerVersionMatch,
  type ServerVersionStatus,
} from '@/lib/serverVersion'

export type VersionGatePhase = 'checking' | 'ok' | 'blocked'

/**
 * @description 产品版本握手：一致才放行；否则阻塞并引导升级 App 或服务端
 */
export function useServerVersionGate() {
  const [phase, setPhase] = useState<VersionGatePhase>('checking')
  const [status, setStatus] = useState<ServerVersionStatus | null>(null)
  const [clientVersion, setClientVersion] = useState('')
  const [serverVersion, setServerVersion] = useState('')
  const [updateInfo, setUpdateInfo] = useState<AppReleaseInfo | null>(null)
  const [busy, setBusy] = useState(false)

  const runCheck = useCallback(async () => {
    if (needsForcedServerConfig()) {
      setPhase('ok')
      setStatus(null)
      setUpdateInfo(null)
      return
    }
    setBusy(true)
    setPhase('checking')
    try {
      const result = await checkServerVersionMatch()
      setClientVersion(result.clientVersion)
      setServerVersion(result.serverVersion)
      setStatus(result.status)
      if (result.status === 'match') {
        setPhase('ok')
        setUpdateInfo(null)
        return
      }
      setPhase('blocked')
      if (result.status === 'client_older') {
        try {
          const update = await checkForAppUpdate()
          setUpdateInfo(update.status === 'available' ? update.latest : null)
        } catch {
          setUpdateInfo(null)
        }
      } else {
        setUpdateInfo(null)
      }
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void runCheck()
    function onClientChanged() {
      void runCheck()
    }
    window.addEventListener('shilv-pb-client-changed', onClientChanged)
    return () => {
      window.removeEventListener('shilv-pb-client-changed', onClientChanged)
    }
  }, [runCheck])

  /** 阻塞弹窗主按钮：App 旧则下载更新，否则重新握手 */
  async function onPrimaryAction() {
    if (status === 'client_older') {
      setBusy(true)
      try {
        let info = updateInfo
        if (!info) {
          const update = await checkForAppUpdate()
          if (update.status !== 'available') {
            showToast('暂未获取到安装包地址，请稍后重试或前往发布页下载')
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
      } catch (error) {
        const text = error instanceof Error ? error.message : '更新失败'
        showToast(text)
      } finally {
        setBusy(false)
      }
      return
    }
    await runCheck()
  }

  return {
    phase,
    status,
    clientVersion,
    serverVersion,
    busy,
    onPrimaryAction,
    recheck: runCheck,
  }
}
