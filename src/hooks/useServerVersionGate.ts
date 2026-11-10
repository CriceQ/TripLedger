/**
 * @file App 启动最早期的产品版本硬门闸（未登录即可拦截）
 * @description
 * - 拉取 server_version.json，按 SemVer 主版本判定
 * - 跨主版本客户端偏旧 / 客户端新于服务端 → blocked（全屏不可关）
 * - 同主版本客户端偏旧 → ok（交给顶部软横幅，不阻断）
 * - 断网或拉不到清单 → 视为 ok，允许离线进入（避免死锁）
 * - 未配置服务器地址 → 跳过，交给登录页强制配置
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
import { resolveIsDevChannel } from '@/lib/devChannel'
import {
  checkServerVersionMatch,
  type ServerVersionStatus,
} from '@/lib/serverVersion'

export type VersionGatePhase = 'checking' | 'ok' | 'blocked'

/**
 * @description 启动期版本握手：与登录态解耦，尽早在 Splash「加载中」阶段完成。
 * Dev / 测试包跳过硬门闸，方便对着旧服务端联调。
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
    // 拾旅 Dev / Vite DEV：不拦「服务器过低 / 客户端过旧」
    if (await resolveIsDevChannel()) {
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

      // 一致 / 断网 / 同主版本偏旧：不硬锁；软提示由 useSoftUpdateBanner 负责
      if (
        result.status === 'match' ||
        result.status === 'unavailable' ||
        result.status === 'client_older_soft'
      ) {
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

  /** 阻塞屏主按钮：App 旧则下载；服务端旧则重新握手 */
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
        showToast(error instanceof Error ? error.message : '更新失败')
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
