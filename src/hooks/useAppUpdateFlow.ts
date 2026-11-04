/**
 * @file 应用更新流程
 * @description
 * 设置页检查更新、下载 APK 与调起安装的状态机。
 * Android 下载 APK 再调起安装；iOS 打开 App Store。
 */
import { Capacitor } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { showToast } from '@/components/ui/Toast'
import {
  type AppReleaseInfo,
  checkForAppUpdate,
  downloadApk,
  findCachedApk,
  getCurrentAppVersion,
  installDownloadedApk,
  normalizeVersion,
  openIosUpdate,
} from '@/lib/appUpdate'

/** 构建期注入的版本号；原生读不到运行时版本时用它兜底，展示时带 v 前缀。 */
const APP_VERSION = `v${__APP_VERSION__}`

/** 检查更新流程：空闲、检查中、有新版、下载中、安装中、已是最新。 */
export type UpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'latest'

/**
 * @description 设置页检查更新、下载与安装。版本标签供关于行和页脚共用。
 */
export function useAppUpdateFlow() {
  const [updatePromptOpen, setUpdatePromptOpen] = useState(false)
  const [updateState, setUpdateState] = useState<UpdateState>('idle')
  const [updateInfo, setUpdateInfo] = useState<AppReleaseInfo | null>(null)
  const [updateCached, setUpdateCached] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState(0)
  const [appVersion, setAppVersion] = useState(() => normalizeVersion(__APP_VERSION__))
  // 运行时版本为空时退回构建期版本，标签始终带 v
  const versionLabel = `v${appVersion || normalizeVersion(APP_VERSION)}`
  const updateBusy =
    updateState === 'checking' ||
    updateState === 'downloading' ||
    updateState === 'installing'

  // 原生壳优先用安装包版本；读失败则保留构建期版本，设置页仍能显示
  useEffect(() => {
    void getCurrentAppVersion()
      .then((version) => {
        // 空版本不当成有效值，继续用构建期版本
        if (version) setAppVersion(version)
      })
      .catch(() => {
        // 读运行时版本失败：保留构建期版本，不 toast，避免进设置就报错
        // keep build-time version
      })
  }, [])

  /** 关掉更新弹窗并回到空闲，下载进度一并清掉。 */
  function resetUpdateUi() {
    setUpdateState('idle')
    setUpdateInfo(null)
    setUpdateCached(false)
    setDownloadProgress(0)
    setUpdatePromptOpen(false)
  }

  /**
   * 向发布源查询是否有新版本。
   * latest：toast 并停在「已是最新」。
   * 有更新：Android 再看本地是否已缓存 APK，然后打开更新弹窗。
   * 异常：toast 后回到 idle，避免按钮一直停在「检查中」。
   */
  async function checkForUpdate() {
    if (updateBusy) return
    setUpdateState('checking')
    setUpdateInfo(null)
    setUpdateCached(false)
    setDownloadProgress(0)
    setUpdatePromptOpen(false)
    try {
      const result = await checkForAppUpdate()
      if (result.status === 'latest') {
        setUpdateState('latest')
        showToast(`已是最新版本 v${result.current}`)
        return
      }
      setAppVersion(result.current)
      setUpdateInfo(result.latest)
      // 只有 Android 有 APK 缓存；其它平台 cached 固定 false，弹窗走商店或提示
      const cached =
        Capacitor.getPlatform() === 'android'
          ? Boolean(await findCachedApk(result.latest.version, result.latest.apkUrl))
          : false
      setUpdateCached(cached)
      setUpdateState('available')
      setUpdatePromptOpen(true)
    } catch (error) {
      // 检查失败：Error.message，否则 String(error)；error 为空时用「检查更新失败」，并退出 checking
      const text = error instanceof Error ? error.message : String(error ?? '检查更新失败')
      showToast(`检查更新失败：${text}`)
      setUpdateState('idle')
    }
  }

  /**
   * 按平台执行更新。
   * iOS：打开 App Store，失败回到 available，弹窗仍在。
   * 非 iOS 且非 Android：提示去手机 App 并收起。
   * Android：已缓存则跳过下载直接安装，否则下载后调起系统安装。
   * 下载或安装失败回到 available 并清进度，方便重试。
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
        // 打开商店失败：保留 available，用户可再点一次；空 error 用「打开失败」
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

    setUpdatePromptOpen(true)
    const alreadyCached = await findCachedApk(updateInfo.version, updateInfo.apkUrl)
    setUpdateState(alreadyCached ? 'installing' : 'downloading')
    // 100：已缓存视为进度完成，界面直接进入安装，不再从 0 走下载条
    setDownloadProgress(alreadyCached ? 100 : 0)
    try {
      const localPath = await downloadApk(
        updateInfo.version,
        updateInfo.apkUrl,
        setDownloadProgress,
      )
      setDownloadProgress(100) // 下载结束拉满，再进入安装，避免停在 99
      setUpdateCached(true)
      setUpdateState('installing')
      await installDownloadedApk(localPath)
      showToast('已调起系统安装界面')
      resetUpdateUi()
    } catch (error) {
      // 下载或安装失败：回到 available、进度归零，弹窗留着以便重试；空 error 用「下载失败」
      const text = error instanceof Error ? error.message : String(error ?? '下载失败')
      showToast(`更新失败：${text}`)
      setUpdateState('available')
      setDownloadProgress(0)
    }
  }

  return {
    updatePromptOpen,
    updateState,
    updateInfo,
    updateCached,
    downloadProgress,
    versionLabel,
    updateBusy,
    checkForUpdate,
    confirmUpdateDownload,
    resetUpdateUi,
  }
}

export type AppUpdateFlow = ReturnType<typeof useAppUpdateFlow>
