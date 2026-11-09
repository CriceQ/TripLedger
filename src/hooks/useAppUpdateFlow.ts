/**
 * @file 应用更新流程
 * @description
 * 设置页检查更新与调起更新。
 * Android：交给系统浏览器/下载管理器下载 APK（切后台不断流）；
 * iOS：打开 App Store。
 */
import { Capacitor } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { showToast } from '@/components/ui/Toast'
import {
  type AppReleaseInfo,
  checkForAppUpdate,
  getCurrentAppVersion,
  normalizeVersion,
  openIosUpdate,
  openSystemApkDownload,
} from '@/lib/appUpdate'

/** 构建期注入的版本号；原生读不到运行时版本时用它兜底，展示时带 v 前缀。 */
const APP_VERSION = `v${__APP_VERSION__}`

/** 检查更新流程：空闲、检查中、有新版、已是最新。 */
export type UpdateState = 'idle' | 'checking' | 'available' | 'latest'

/**
 * @description 设置页检查更新。版本标签供关于行和页脚共用。
 */
export function useAppUpdateFlow() {
  const [updatePromptOpen, setUpdatePromptOpen] = useState(false)
  const [updateState, setUpdateState] = useState<UpdateState>('idle')
  const [updateInfo, setUpdateInfo] = useState<AppReleaseInfo | null>(null)
  const [appVersion, setAppVersion] = useState(() => normalizeVersion(__APP_VERSION__))
  const versionLabel = `v${appVersion || normalizeVersion(APP_VERSION)}`
  const updateBusy = updateState === 'checking'

  useEffect(() => {
    void getCurrentAppVersion()
      .then((version) => {
        if (version) setAppVersion(version)
      })
      .catch(() => {
        // keep build-time version
      })
  }, [])

  function resetUpdateUi() {
    setUpdateState('idle')
    setUpdateInfo(null)
    setUpdatePromptOpen(false)
  }

  /**
   * 向发布源查询是否有新版本。
   */
  async function checkForUpdate() {
    if (updateBusy) return
    setUpdateState('checking')
    setUpdateInfo(null)
    setUpdatePromptOpen(false)
    try {
      const result = await checkForAppUpdate()
      if (result.status === 'latest') {
        setUpdateState('latest')
        // 用线上清单版本，避免「本机还是 1.6.1」被误读成「最新只有 1.6.1」
        showToast(`已是最新版本 v${result.latest}`)
        return
      }
      setAppVersion(result.current)
      setUpdateInfo(result.latest)
      setUpdateState('available')
      setUpdatePromptOpen(true)
      showToast(`发现新版本 v${result.latest.version}`)
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error ?? '检查更新失败')
      showToast(`检查更新失败：${text}`)
      setUpdateState('idle')
    }
  }

  /**
   * 按平台执行更新。
   * iOS → App Store；Android → 系统下载管理器；其它 → 提示。
   */
  async function confirmUpdateDownload() {
    if (!updateInfo?.version) {
      showToast('更新信息不完整')
      resetUpdateUi()
      return
    }
    if (updateState !== 'available') return

    const platform = Capacitor.getPlatform()
    if (platform === 'ios') {
      try {
        await openIosUpdate(updateInfo.iosUrl)
        resetUpdateUi()
      } catch (error) {
        const text = error instanceof Error ? error.message : String(error ?? '打开失败')
        showToast(`无法打开 App Store：${text}`)
        setUpdateState('available')
      }
      return
    }

    if (platform !== 'android') {
      showToast('请在手机 App 中更新')
      resetUpdateUi()
      return
    }

    if (!updateInfo.apkUrl) {
      showToast('缺少 APK 下载地址')
      resetUpdateUi()
      return
    }

    try {
      await openSystemApkDownload(updateInfo.apkUrl)
      showToast('已交给系统下载，完成后请点击通知安装')
      resetUpdateUi()
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error ?? '打开失败')
      showToast(`无法打开下载：${text}`)
      setUpdateState('available')
    }
  }

  return {
    updatePromptOpen,
    updateState,
    updateInfo,
    /** 已改为系统下载，不再提示「本机缓存可安装」 */
    updateCached: false,
    downloadProgress: 0,
    versionLabel,
    updateBusy,
    checkForUpdate,
    confirmUpdateDownload,
    resetUpdateUi,
  }
}

export type AppUpdateFlow = ReturnType<typeof useAppUpdateFlow>
