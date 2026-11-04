/**
 * @file 设置页（个人中心）
 * @description
 * 展示昵称与邮箱、默认币种、行程结算开关、服务器地址和应用更新。
 * 未验证邮箱可重发验证信，冷却截止时间放在 localStorage，刷新后续倒计时。
 * Android 下载 APK 再调起安装；iOS 打开 App Store。更换服务器成功后立刻登出，避免旧 token 打到新 PocketBase。
 */
import { Capacitor } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { getCurrentPocketBaseUrl, pb } from '../api/pocketbase'
import { useEmailVerified } from '../hooks/useEmailVerified'
import {
  type AppReleaseInfo,
  checkForAppUpdate,
  downloadApk,
  findCachedApk,
  getCurrentAppVersion,
  installDownloadedApk,
  normalizeVersion,
  openIosUpdate,
} from '../lib/appUpdate'
import {
  loadDefaultCurrency,
  loadSettlementEnabled,
  saveDefaultCurrency,
  saveSettlementEnabled,
} from '../storage'
import { CURRENCIES } from '../types'
import CenterModal from './CenterModal'
import ServerConfigModal from './ServerConfigModal'
import { showToast } from './Toast'
import UpdateModal from './UpdateModal'

/** 重发验证邮件的冷却秒数，成功发送后才开始计。 */
const VERIFY_COOLDOWN_SEC = 60
/** localStorage：冷却结束的绝对时间戳（毫秒），刷新后仍能续上倒计时。 */
const VERIFY_COOLDOWN_KEY = 'shilv.verifyCooldownUntil'

/** 设置卡片：浅边框和极轻阴影，和账本页卡片同一套表面。 */
const cardClass =
  'rounded-2xl border border-gray-200/50 bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)]'

type SettingsProps = {
  /** 退出登录，或更换服务器后强制重新登录。 */
  onLogout: () => void
}

/** 构建期注入的版本号；原生读不到运行时版本时用它兜底，展示时带 v 前缀。 */
const APP_VERSION = `v${__APP_VERSION__}`

/** 检查更新流程：空闲、检查中、有新版、下载中、安装中、已是最新。 */
type UpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'latest'

/**
 * @description 检查更新旁的细线旋转指示。aria-hidden，避免读屏把装饰图标念出来。
 */
function UpdateSpinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`animate-spin ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M12 3a9 9 0 1 1-6.364 15.364" strokeLinecap="round" />
    </svg>
  )
}

/**
 * @description 按本地截止时间计算验证邮件还要冷却多少秒。
 * @returns 无记录、损坏或已过期时为 0，避免倒计时出现负数
 */
function readCooldownLeft(): number {
  const raw = localStorage.getItem(VERIFY_COOLDOWN_KEY)
  const until = Number(raw)
  // 空串、损坏或非数字：当没有冷却
  if (!Number.isFinite(until)) return 0
  // 毫秒差进一成秒，保证按钮在截止前不会提前显示「去验证」
  return Math.max(0, Math.ceil((until - Date.now()) / 1000))
}

/** 行尾箭头，仅装饰。 */
function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="h-4 w-4 text-[#9ca3af]"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path d="M7.5 5 12.5 10 7.5 15" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** 昵称旁的编辑图标，仅装饰。 */
function EditIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  )
}

/**
 * @description 个人中心：资料、币种、结算开关、服务器与应用更新。
 * @param props.onLogout 退出或换服务器后由上层清会话
 */
export default function Settings({ onLogout }: SettingsProps) {
  // record 可能尚未水合：?? '' 让后续判断是空串，而不是字符串 "undefined"
  const email = String(pb.authStore.record?.email ?? '')
  const userId = String(pb.authStore.record?.id ?? '')
  const verified = useEmailVerified()
  const [busy, setBusy] = useState(false)
  const [cooldownLeft, setCooldownLeft] = useState(readCooldownLeft)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [nameEditOpen, setNameEditOpen] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  // 昵称为空时用「我」占位，避免头像和标题空白
  const [userName, setUserName] = useState(
    () => String(pb.authStore.record?.name ?? '').trim() || '我',
  )
  const [currencyOpen, setCurrencyOpen] = useState(false)
  const [serverOpen, setServerOpen] = useState(false)
  const [serverUrl, setServerUrl] = useState(() => getCurrentPocketBaseUrl())
  const [updatePromptOpen, setUpdatePromptOpen] = useState(false)
  const [updateState, setUpdateState] = useState<UpdateState>('idle')
  const [updateInfo, setUpdateInfo] = useState<AppReleaseInfo | null>(null)
  const [updateCached, setUpdateCached] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState(0)
  const [appVersion, setAppVersion] = useState(() => normalizeVersion(__APP_VERSION__))
  const [defaultCurrency, setDefaultCurrency] = useState(loadDefaultCurrency)
  const [settlementEnabled, setSettlementEnabled] = useState(loadSettlementEnabled)
  // 运行时版本为空时退回构建期版本，标签始终带 v
  const versionLabel = `v${appVersion || normalizeVersion(APP_VERSION)}`
  const avatarLetter = userName.slice(0, 1).toUpperCase()
  const coolingDown = cooldownLeft > 0
  const updateBusy =
    updateState === 'checking' ||
    updateState === 'downloading' ||
    updateState === 'installing'

  // 冷却中每秒重读截止时间；到 0 删 key 并停表，避免过期时间戳一直留在 localStorage
  useEffect(() => {
    if (!coolingDown) return
    const timer = window.setInterval(() => {
      const left = readCooldownLeft()
      setCooldownLeft(left)
      if (left <= 0) {
        localStorage.removeItem(VERIFY_COOLDOWN_KEY)
        window.clearInterval(timer)
      }
    }, 1000) // 1 秒一跳，和按钮上的剩余秒数对齐
    return () => window.clearInterval(timer)
  }, [coolingDown])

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

  /**
   * 打开昵称编辑。当前展示名若只是占位「我」，输入框留空，避免把占位写回服务器。
   */
  function openNameEdit() {
    const current = String(pb.authStore.record?.name ?? '').trim() || userName
    setNameDraft(current === '我' ? '' : current)
    setNameEditOpen(true)
  }

  /**
   * 把昵称写回 PocketBase users，并同步 authStore。
   * 失败只 toast，不关弹窗，方便改完重试。
   */
  async function saveDisplayName() {
    const next = nameDraft.trim()
    // 空白昵称不提交，避免把 name 更新成空串
    if (!next) {
      showToast('请输入昵称')
      return
    }
    if (!userId || busy) return
    if (next === userName) {
      setNameEditOpen(false)
      return
    }
    setBusy(true)
    try {
      const updated = await pb.collection('users').update(userId, { name: next })
      pb.authStore.save(pb.authStore.token, updated)
      // 服务端没回 name 时用刚提交的昵称，再空则仍用 next，避免标题变空白
      setUserName(String(updated.name ?? next).trim() || next)
      setNameEditOpen(false)
      showToast('昵称已更新')
    } catch (error) {
      // update 失败（校验或网络）：展示 Error.message，否则用固定兜底，编辑框保持打开
      showToast(error instanceof Error ? error.message : '昵称更新失败')
    } finally {
      setBusy(false)
    }
  }

  /**
   * 请求 PocketBase 重发验证邮件。成功才把冷却截止时间写入 localStorage。
   * 失败只 toast，不写冷却，用户可以立刻再试。
   */
  async function sendVerification() {
    if (!email || busy || cooldownLeft > 0) return
    setBusy(true)
    try {
      await pb.collection('users').requestVerification(email)
      // 秒转毫秒：存绝对截止时间，刷新后 readCooldownLeft 仍能算出剩余秒
      const until = Date.now() + VERIFY_COOLDOWN_SEC * 1000
      localStorage.setItem(VERIFY_COOLDOWN_KEY, String(until))
      setCooldownLeft(VERIFY_COOLDOWN_SEC)
      showToast('验证邮件已发送，请前往邮箱查收')
    } catch (error) {
      // requestVerification 失败：非 Error 用「发送失败」兜底，不进入冷却
      const text = error instanceof Error ? error.message : '发送失败'
      showToast(`发送失败：${text}`)
    } finally {
      setBusy(false)
    }
  }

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

  return (
    <div className="space-y-6">
      <header
        className="sticky top-0 z-40 bg-[#f5f5f4] px-6 pb-2"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
      >
        <h1 className="font-sans text-2xl font-extralight tracking-wide text-[#4a5568]">设置</h1>
        <p className="mt-1 text-xs font-light text-[#9ca3af]">个人中心</p>
      </header>

      <div className="space-y-6 px-6">
      {email && !verified ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#fef3c7] px-4 py-3">
          <p className="min-w-0 text-sm font-light text-[#d97706]">邮箱尚未验证，部分功能可能受限</p>
          <button
            type="button"
            className="shrink-0 rounded-full bg-white/80 px-3 py-1.5 text-xs font-light text-[#d97706] disabled:opacity-60"
            disabled={busy || cooldownLeft > 0}
            onClick={() => {
              void sendVerification()
            }}
          >
            {cooldownLeft > 0 ? `${cooldownLeft}s` : '去验证'}
          </button>
        </div>
      ) : null}

      <section className={cardClass}>
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#fafaf8] text-base font-light text-[#787774]">
            {avatarLetter}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <p className="truncate text-base font-light text-[#4a5568]">{userName}</p>
              <button
                type="button"
                aria-label="编辑昵称"
                className="inline-flex shrink-0 items-center justify-center p-0.5 text-[#c4c4c0] transition-opacity active:opacity-60"
                onClick={openNameEdit}
              >
                <EditIcon />
              </button>
            </div>
            <p className="mt-0.5 truncate text-xs font-light text-[#9ca3af]">
              {/* 未登录或 record 无邮箱时显示占位，避免空白行 */}
              {email || '未登录'}
            </p>
          </div>
        </div>
      </section>

      <section className={cardClass}>
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
          onClick={() => setCurrencyOpen(true)}
        >
          <span className="text-sm font-light text-[#4a5568]">默认币种</span>
          <span className="flex items-center gap-1 text-xs font-light text-[#9ca3af]">
            {defaultCurrency}
            <ChevronIcon />
          </span>
        </button>
        <div className="border-b border-[#d4d4cf]/60" />
        <div className="flex min-h-11 items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-light text-[#4a5568]">开启行程结算</p>
            <p className="mt-0.5 text-[11px] font-light text-[#9ca3af]">
              在行程详情顶栏显示结算入口
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settlementEnabled}
            aria-label="开启行程结算"
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${
              settlementEnabled ? 'bg-[#4a5568]' : 'bg-[#d4d4cf]'
            }`}
            onClick={() => {
              const next = !settlementEnabled
              setSettlementEnabled(next)
              saveSettlementEnabled(next)
              showToast(next ? '已开启行程结算' : '已关闭行程结算')
            }}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                settlementEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
        <div className="border-b border-[#d4d4cf]/60" />
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
          onClick={() => setServerOpen(true)}
        >
          <span className="shrink-0 text-sm font-light text-[#4a5568]">服务器环境</span>
          <span className="flex min-w-0 items-center gap-1 text-xs font-light text-[#9ca3af]">
            <span className="truncate">{serverUrl}</span>
            <ChevronIcon />
          </span>
        </button>
        <div className="border-b border-[#d4d4cf]/60" />
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between gap-3 text-left disabled:opacity-60"
          disabled={updateBusy}
          onClick={() => {
            void checkForUpdate()
          }}
        >
          <span className="text-sm font-light text-[#4a5568]">检查更新</span>
          <span className="flex items-center gap-1 text-xs font-light text-[#9ca3af]">
            {updateState === 'checking' ? (
              <>
                <UpdateSpinner className="h-3.5 w-3.5" />
                检查中
              </>
            ) : updateState === 'latest' ? (
              '已是最新'
            ) : (
              versionLabel
            )}
            <ChevronIcon />
          </span>
        </button>
      </section>

      <div className="mt-10 space-y-4 pb-4">
        <div className="flex justify-center">
          <button
            type="button"
            className="w-2/3 rounded-lg border border-[#d4a0a0]/30 bg-transparent py-3 text-center text-sm font-light text-[#d4a0a0] transition-opacity active:opacity-70"
            onClick={() => setLogoutOpen(true)}
          >
            退出登录
          </button>
        </div>
        <p className="text-center text-[11px] font-light text-[#9ca3af]">
          拾旅 {versionLabel} · 旅行记账
        </p>
      </div>
      </div>

      <CenterModal
        open={logoutOpen}
        title="确认退出当前账号吗？"
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false)
          // 立刻清会话，避免界面停在半退出状态（按钮已关、会话还在）
          // Clear immediately so the UI cannot linger in a half-logged-out state.
          onLogout()
          showToast('已退出登录')
        }}
        confirmLabel="退出"
        cancelLabel="取消"
      >
        <p className="px-5 py-3 text-center text-xs font-light text-[#9ca3af]">
          退出后需要重新登录才能同步账单
        </p>
      </CenterModal>

      <CenterModal
        open={nameEditOpen}
        title="修改昵称"
        onClose={() => {
          // 保存请求未结束时不准关，避免用户以为取消了但 update 仍会写回
          if (busy) return
          setNameEditOpen(false)
        }}
        onConfirm={() => {
          void saveDisplayName()
        }}
        confirmLabel="保存"
        cancelLabel="取消"
        confirmDisabled={busy}
      >
        <div className="px-5 pb-2 pt-1">
          <input
            className="h-11 w-full rounded-lg border border-[#d4d4cf]/80 bg-[#fafaf8] px-3 text-sm font-light text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400/40"
            placeholder="输入昵称"
            maxLength={32} // 32：昵称输入上限，避免超长 name 打到 users.update
            value={nameDraft}
            autoFocus
            onChange={(event) => setNameDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              void saveDisplayName()
            }}
          />
        </div>
      </CenterModal>

      <CenterModal
        open={currencyOpen}
        title="默认币种"
        onClose={() => setCurrencyOpen(false)}
        showFooter={false}
      >
        <div className="px-5 pb-5 pt-2">
          <div className="flex flex-wrap gap-2">
            {CURRENCIES.map((currency) => {
              const selected = currency === defaultCurrency
              return (
                <button
                  key={currency}
                  type="button"
                  className={`rounded-full border px-3 py-1.5 text-sm font-light transition-opacity active:opacity-70 ${
                    selected
                      ? 'border-[#4a5568]/40 bg-[#4a5568]/10 text-[#4a5568]'
                      : 'border-[#d4d4cf]/80 text-[#787774]'
                  }`}
                  onClick={() => {
                    setDefaultCurrency(currency)
                    saveDefaultCurrency(currency)
                    setCurrencyOpen(false)
                    showToast(`默认币种已设为 ${currency}`)
                  }}
                >
                  {currency}
                </button>
              )
            })}
          </div>
        </div>
      </CenterModal>

      <ServerConfigModal
        open={serverOpen}
        onClose={() => setServerOpen(false)}
        onSaved={(url) => {
          // 换服务器后旧 token 对不上新 PocketBase，必须登出再登录
          setServerUrl(url)
          onLogout()
        }}
      />

      <UpdateModal
        open={updatePromptOpen}
        state={
          updateState === 'downloading' || updateState === 'installing'
            ? updateState
            : 'available'
        }
        info={updateInfo}
        cached={updateCached}
        downloadProgress={downloadProgress}
        onClose={() => {
          // 下载或安装中禁止关掉，避免用户以为取消了但仍在写 APK / 调起安装
          if (updateState === 'downloading' || updateState === 'installing') return
          resetUpdateUi()
        }}
        onConfirm={() => {
          void confirmUpdateDownload()
        }}
      />
    </div>
  )
}
