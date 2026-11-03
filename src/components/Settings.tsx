import { Capacitor } from '@capacitor/core'
import { CapacitorUpdater } from '@capgo/capacitor-updater'
import type { LatestVersion } from '@capgo/capacitor-updater'
import { useEffect, useState } from 'react'
import { getCurrentPocketBaseUrl, pb } from '../api/pocketbase'
import { useEmailVerified } from '../hooks/useEmailVerified'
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

const VERIFY_COOLDOWN_SEC = 60
const VERIFY_COOLDOWN_KEY = 'shilv.verifyCooldownUntil'

const cardClass =
  'rounded-2xl border border-gray-200/50 bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)]'

type SettingsProps = {
  onLogout: () => void
}

const APP_VERSION = `v${__APP_VERSION__}`

type UpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'latest'

function normalizeVersion(value: string | undefined | null): string {
  return String(value ?? '')
    .trim()
    .replace(/^v/i, '')
}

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

function readCooldownLeft(): number {
  const raw = localStorage.getItem(VERIFY_COOLDOWN_KEY)
  const until = Number(raw)
  if (!Number.isFinite(until)) return 0
  return Math.max(0, Math.ceil((until - Date.now()) / 1000))
}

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

export default function Settings({ onLogout }: SettingsProps) {
  const email = String(pb.authStore.record?.email ?? '')
  const userId = String(pb.authStore.record?.id ?? '')
  const verified = useEmailVerified()
  const [busy, setBusy] = useState(false)
  const [cooldownLeft, setCooldownLeft] = useState(readCooldownLeft)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [nameEditOpen, setNameEditOpen] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [userName, setUserName] = useState(
    () => String(pb.authStore.record?.name ?? '').trim() || '我',
  )
  const [prefOpen, setPrefOpen] = useState(false)
  const [serverOpen, setServerOpen] = useState(false)
  const [serverUrl, setServerUrl] = useState(() => getCurrentPocketBaseUrl())
  const [aboutOpen, setAboutOpen] = useState(false)
  const [updateState, setUpdateState] = useState<UpdateState>('idle')
  const [updateInfo, setUpdateInfo] = useState<LatestVersion | null>(null)
  const [downloadProgress, setDownloadProgress] = useState(0)
  const [bundleVersion, setBundleVersion] = useState('')
  const [defaultCurrency, setDefaultCurrency] = useState(loadDefaultCurrency)
  const [settlementEnabled, setSettlementEnabled] = useState(loadSettlementEnabled)
  const versionLabel = bundleVersion ? `v${bundleVersion}` : APP_VERSION
  const avatarLetter = userName.slice(0, 1).toUpperCase()
  const coolingDown = cooldownLeft > 0

  useEffect(() => {
    if (!coolingDown) return
    const timer = window.setInterval(() => {
      const left = readCooldownLeft()
      setCooldownLeft(left)
      if (left <= 0) {
        localStorage.removeItem(VERIFY_COOLDOWN_KEY)
        window.clearInterval(timer)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [coolingDown])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    void CapacitorUpdater.current()
      .then((current) => {
        const version = String(current?.bundle?.version ?? '').trim()
        if (version && version !== 'builtin') setBundleVersion(version)
      })
      .catch(() => {
        // ignore
      })
  }, [])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let handle: { remove: () => Promise<void> } | undefined
    void CapacitorUpdater.addListener('download', (info) => {
      const percent = Math.max(0, Math.min(100, Math.round(Number(info.percent) || 0)))
      setDownloadProgress(percent)
    }).then((listener) => {
      handle = listener
    })
    return () => {
      void handle?.remove()
    }
  }, [])

  function openNameEdit() {
    const current = String(pb.authStore.record?.name ?? '').trim() || userName
    setNameDraft(current === '我' ? '' : current)
    setNameEditOpen(true)
  }

  async function saveDisplayName() {
    const next = nameDraft.trim()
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
      setUserName(String(updated.name ?? next).trim() || next)
      setNameEditOpen(false)
      showToast('昵称已更新')
    } catch (error) {
      showToast(error instanceof Error ? error.message : '昵称更新失败')
    } finally {
      setBusy(false)
    }
  }

  async function sendVerification() {
    if (!email || busy || cooldownLeft > 0) return
    setBusy(true)
    try {
      await pb.collection('users').requestVerification(email)
      const until = Date.now() + VERIFY_COOLDOWN_SEC * 1000
      localStorage.setItem(VERIFY_COOLDOWN_KEY, String(until))
      setCooldownLeft(VERIFY_COOLDOWN_SEC)
      showToast('验证邮件已发送，请前往邮箱查收')
    } catch (error) {
      const text = error instanceof Error ? error.message : '发送失败'
      showToast(`发送失败：${text}`)
    } finally {
      setBusy(false)
    }
  }

  function resetUpdateUi() {
    setUpdateState('idle')
    setUpdateInfo(null)
    setDownloadProgress(0)
  }

  async function checkForUpdate() {
    if (!Capacitor.isNativePlatform()) {
      showToast('请在手机 App 中检查更新')
      return
    }
    if (updateState === 'checking' || updateState === 'downloading' || updateState === 'downloaded') {
      return
    }
    setUpdateState('checking')
    setUpdateInfo(null)
    setDownloadProgress(0)
    try {
      const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string) =>
        new Promise<T>((resolve, reject) => {
          const timer = window.setTimeout(
            () => reject(new Error(`${label}超时，请检查网络后重试`)),
            ms,
          )
          promise.then(
            (value) => {
              window.clearTimeout(timer)
              resolve(value)
            },
            (error) => {
              window.clearTimeout(timer)
              reject(error)
            },
          )
        })

      const [latest, current] = await Promise.all([
        withTimeout(CapacitorUpdater.getLatest(), 15000, '检查更新'),
        withTimeout(CapacitorUpdater.current(), 8000, '读取版本'),
      ])
      const latestVersion = normalizeVersion(latest.version)
      const currentVersion = normalizeVersion(current.bundle?.version)
      const upToDate =
        latest.kind === 'up_to_date' ||
        !latest.url ||
        /no new version|up[_ ]?to[_ ]?date/i.test(latest.message || '') ||
        (Boolean(latestVersion) &&
          Boolean(currentVersion) &&
          latestVersion === currentVersion &&
          currentVersion !== 'builtin')

      if (upToDate) {
        setUpdateState('latest')
        showToast('已是最新版本')
        return
      }

      setUpdateInfo(latest)
      setUpdateState('available')
      showToast(`发现新版本 v${latestVersion || latest.version}`)
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error ?? '检查更新失败')
      if (/no new version|up[_ ]?to[_ ]?date|已是最新/i.test(text)) {
        setUpdateState('latest')
        showToast('已是最新版本')
      } else if (/updateUrl|httpsOnly|network_error|超时/i.test(text)) {
        showToast(/超时/.test(text) ? text : '更新服务器连接失败')
        setUpdateState('idle')
      } else {
        showToast(`检查更新失败：${text}`)
        setUpdateState('idle')
      }
    }
  }

  async function confirmUpdateDownload() {
    if (!updateInfo?.url || !updateInfo.version) {
      showToast('更新信息不完整')
      resetUpdateUi()
      return
    }
    if (updateState === 'downloading' || updateState === 'downloaded') return
    setUpdateState('downloading')
    setDownloadProgress(0)
    try {
      const bundle = await CapacitorUpdater.download({
        url: updateInfo.url,
        version: updateInfo.version,
        checksum: updateInfo.checksum || '',
      })
      setDownloadProgress(100)
      setUpdateState('downloaded')
      await CapacitorUpdater.set(bundle)
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error ?? '下载失败')
      showToast(`更新失败：${text}`)
      resetUpdateUi()
    }
  }

  return (
    <div className="space-y-6">
      <header
        className="sticky top-0 z-40 -mx-6 bg-[#fafaf8] px-6 pb-2"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
      >
        <h1 className="font-sans text-2xl font-extralight tracking-wide text-[#4a5568]">设置</h1>
        <p className="mt-1 text-xs font-light text-[#9ca3af]">个人中心</p>
      </header>

      {!verified ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#fef3c7] px-4 py-3">
          <p className="min-w-0 text-sm font-light text-[#d97706]">邮箱尚未验证，部分功能可能受限</p>
          <button
            type="button"
            className="shrink-0 rounded-full bg-white/80 px-3 py-1.5 text-xs font-light text-[#d97706] disabled:opacity-60"
            disabled={busy || !email || cooldownLeft > 0}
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
              {email || '未登录'}
            </p>
          </div>
        </div>
      </section>

      <section className={cardClass}>
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
          onClick={() => setPrefOpen(true)}
        >
          <span className="text-sm font-light text-[#4a5568]">偏好设置</span>
          <span className="flex items-center gap-1 text-xs font-light text-[#9ca3af]">
            默认 {defaultCurrency}
            {settlementEnabled ? ' · 结算开' : ''}
            <ChevronIcon />
          </span>
        </button>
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
          className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
          onClick={() => setAboutOpen(true)}
        >
          <span className="text-sm font-light text-[#4a5568]">关于拾旅</span>
          <span className="flex items-center gap-1 text-xs font-light text-[#9ca3af]">
            {versionLabel}
            <ChevronIcon />
          </span>
        </button>
      </section>

      <div className="mt-10 flex justify-center pb-4">
        <button
          type="button"
          className="w-2/3 rounded-lg border border-[#d4a0a0]/30 bg-transparent py-3 text-center text-sm font-light text-[#d4a0a0] transition-opacity active:opacity-70"
          onClick={() => setLogoutOpen(true)}
        >
          退出登录
        </button>
      </div>

      <CenterModal
        open={logoutOpen}
        title="确认退出当前账号吗？"
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false)
          showToast('已退出登录')
          window.setTimeout(() => onLogout(), 350)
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
            maxLength={32}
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
        open={prefOpen}
        title="偏好设置"
        onClose={() => setPrefOpen(false)}
        showFooter={false}
      >
        <div className="space-y-5 px-5 pb-5 pt-2">
          <div className="space-y-3">
            <p className="text-xs font-light text-[#787774]">默认币种</p>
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
                      showToast(`默认币种已设为 ${currency}`)
                    }}
                  >
                    {currency}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="border-t border-[#e9e9e7] pt-4">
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
          </div>
        </div>
      </CenterModal>

      <ServerConfigModal
        open={serverOpen}
        onClose={() => setServerOpen(false)}
        onSaved={(url) => {
          setServerUrl(url)
          onLogout()
        }}
      />

      <CenterModal
        open={aboutOpen}
        title="关于拾旅"
        onClose={() => {
          if (updateState === 'downloading' || updateState === 'downloaded') return
          resetUpdateUi()
          setAboutOpen(false)
        }}
        showFooter={false}
      >
        <div className="space-y-4 px-5 pb-5 pt-2 text-center">
          <p className="text-base font-light tracking-wide text-[#4a5568]">拾旅 {versionLabel}</p>
          <p className="text-xs font-light leading-relaxed text-[#787774]">
            账单数据通过 PocketBase 云端同步，本地仅缓存登录态与偏好设置。
          </p>
          <p className="text-[11px] font-light text-[#9ca3af]">
            Thanks to PocketBase, Capacitor, React & Tailwind.
          </p>

          <div className="space-y-3 pt-1">
            {updateState === 'latest' ? (
              <p className="min-h-11 text-sm font-light text-[#787774]">
                当前已是最新版本 {versionLabel}
              </p>
            ) : null}

            {updateState === 'idle' || updateState === 'latest' ? (
              <button
                type="button"
                className="min-h-11 w-full rounded-lg border border-[#d4d4cf]/80 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
                onClick={() => {
                  void checkForUpdate()
                }}
              >
                {updateState === 'latest' ? '再检查一次' : '检查更新'}
              </button>
            ) : null}

            {updateState === 'checking' ? (
              <div className="flex min-h-11 items-center justify-center gap-2 text-sm font-light text-[#787774]">
                <UpdateSpinner />
                <span>检查中…</span>
              </div>
            ) : null}

            {updateState === 'available' && updateInfo ? (
              <div className="space-y-3">
                <p className="text-sm font-light text-[#4a5568]">
                  发现新版本 v{normalizeVersion(updateInfo.version)}，是否更新？
                </p>
                <div className="flex gap-3">
                  <button
                    type="button"
                    className="min-h-11 flex-1 text-sm font-light text-[#787774] transition-opacity active:opacity-70"
                    onClick={() => resetUpdateUi()}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="min-h-11 flex-1 rounded-lg border border-[#4a5568]/25 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
                    onClick={() => {
                      void confirmUpdateDownload()
                    }}
                  >
                    确认更新
                  </button>
                </div>
              </div>
            ) : null}

            {updateState === 'downloading' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 text-sm font-light text-[#787774]">
                  <span>正在下载…</span>
                  <span className="tabular-nums text-[#4a5568]">{downloadProgress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#d4d4cf]/30">
                  <div
                    className="h-full rounded-full bg-[#4a5568] transition-all duration-300 ease-out"
                    style={{ width: `${downloadProgress}%` }}
                  />
                </div>
              </div>
            ) : null}

            {updateState === 'downloaded' ? (
              <p className="min-h-11 text-sm font-light text-[#787774]">下载完成，正在重启…</p>
            ) : null}
          </div>

          <button
            type="button"
            className="min-h-11 w-full text-sm font-light text-[#787774] disabled:opacity-40"
            disabled={updateState === 'downloading' || updateState === 'downloaded'}
            onClick={() => {
              resetUpdateUi()
              setAboutOpen(false)
            }}
          >
            关闭
          </button>
        </div>
      </CenterModal>
    </div>
  )
}
