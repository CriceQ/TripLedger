/**
 * @file 配置 PocketBase 服务器地址
 * @description
 * 保存前先规范化对比：未改动只关弹窗，绝不清 Token；
 * 真实变更需二次确认后才写入并触发 onSaved（登出）。
 * 遮罩 / 返回键只关闭，不保存。
 */
import { Capacitor } from '@capacitor/core'
import { useEffect, useRef, useState } from 'react'
import {
  canonicalizeServerUrl,
  getCurrentPocketBaseUrl,
  getStoredPocketBaseUrl,
  isBlockedDeveloperPocketBaseUrl,
  needsForcedServerConfig,
  parseServerConfigQrPayload,
  updatePocketBaseUrl,
} from '@/api/pocketbase'
import CenterModal from '@/components/ui/CenterModal'
import ScannerOverlay from '@/pages/ScannerOverlay'
import { showToast } from '@/components/ui/Toast'

type ServerConfigModalProps = {
  open: boolean
  onClose: () => void
  /** 强制配置闸：未存合法地址前不应轻易关掉（由父级配合） */
  required?: boolean
  /** 真实换服并写入后回调（如强制登出） */
  onSaved?: (url: string) => void
}

function ScanLineIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M7 4H5a1 1 0 0 0-1 1v2" />
      <path d="M17 4h2a1 1 0 0 1 1 1v2" />
      <path d="M7 20H5a1 1 0 0 1-1-1v-2" />
      <path d="M17 20h2a1 1 0 0 0 1-1v-2" />
      <path d="M4 12h16" />
    </svg>
  )
}

/**
 * @description 当前生效地址（对比基准）
 */
function resolveCurrentServerUrl(required: boolean): string {
  if (required) {
    const stored = getStoredPocketBaseUrl()
    if (stored && !isBlockedDeveloperPocketBaseUrl(stored)) return stored
  }
  return getCurrentPocketBaseUrl()
}

/**
 * @description 服务器地址配置弹窗（手动输入 / 原生扫码）
 */
export default function ServerConfigModal({
  open,
  onClose,
  required = false,
  onSaved,
}: ServerConfigModalProps) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const pendingUrlRef = useRef('')
  const canScan = Capacitor.isNativePlatform()

  // 每次打开重置输入：强制模式不预填被屏蔽的开发地址
  useEffect(() => {
    if (!open) {
      setScanning(false)
      setConfirmOpen(false)
      pendingUrlRef.current = ''
      return
    }
    setValue(resolveCurrentServerUrl(required))
  }, [open, required])

  function dismissOnly() {
    if (busy || scanning || confirmOpen) return
    onClose()
  }

  function applySaved(next: string) {
    showToast('服务器地址已更新，请重新登录')
    onSaved?.(next)
    setConfirmOpen(false)
    onClose()
  }

  /**
   * @description 校验 + 规范化对比；同址只关窗，异址弹出二次确认
   */
  function handleSave() {
    if (busy || scanning || confirmOpen) return
    const trimmed = value.trim()
    if (!/^https?:\/\//i.test(trimmed)) {
      showToast('请使用 http:// 或 https:// 开头的地址')
      return
    }

    let nextCanonical: string
    let currentCanonical: string
    try {
      nextCanonical = canonicalizeServerUrl(trimmed)
      currentCanonical = canonicalizeServerUrl(resolveCurrentServerUrl(required))
    } catch (error) {
      showToast(error instanceof Error ? error.message : '服务器地址格式不正确')
      return
    }

    if (nextCanonical === currentCanonical) {
      showToast('服务器地址未改变')
      onClose()
      return
    }

    pendingUrlRef.current = trimmed
    setConfirmOpen(true)
  }

  function handleConfirmChange() {
    if (busy) return
    setBusy(true)
    try {
      const next = updatePocketBaseUrl(pendingUrlRef.current || value)
      if (needsForcedServerConfig()) {
        throw new Error('请配置您自己的 PocketBase 服务器地址')
      }
      applySaved(next)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '保存失败')
    } finally {
      setBusy(false)
    }
  }

  function handleScanSuccess(raw: string) {
    setScanning(false)
    try {
      const parsed = parseServerConfigQrPayload(raw)
      setValue(parsed)

      const nextCanonical = canonicalizeServerUrl(parsed)
      const currentCanonical = canonicalizeServerUrl(resolveCurrentServerUrl(required))
      if (nextCanonical === currentCanonical) {
        showToast('服务器地址未改变')
        onClose()
        return
      }

      pendingUrlRef.current = parsed
      setConfirmOpen(true)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '扫码失败')
    }
  }

  if (!open) return null

  return (
    <>
      {!scanning ? (
        <CenterModal
          open={open && !confirmOpen}
          title="配置服务器地址"
          onClose={dismissOnly}
          showFooter={false}
          dismissible={!required}
        >
          <div className="space-y-5 px-5 pb-5 pt-1">
            <p className="text-center text-[12px] font-light tracking-wide text-[#9ca3af]">
              请输入您的 PocketBase 地址
            </p>

            <div className="relative">
              <input
                className={`w-full min-w-0 rounded-xl border border-[#e5e5e0] bg-white py-3 text-sm font-light text-[#4a5568] outline-none placeholder:text-[#c4c4c0] transition-colors focus:border-[#c8c8c2] ${
                  canScan ? 'pl-3.5 pr-11' : 'px-3.5'
                }`}
                type="url"
                inputMode="url"
                enterKeyHint="done"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="http://你的服务器IP:8090"
                value={value}
                disabled={busy}
                onChange={(event) => setValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  handleSave()
                }}
              />

              {canScan ? (
                <button
                  type="button"
                  aria-label="扫码"
                  disabled={busy}
                  className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-[#6b7280] transition-opacity active:opacity-60 disabled:opacity-40"
                  onClick={() => setScanning(true)}
                >
                  <ScanLineIcon className="h-[18px] w-[18px]" />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              disabled={busy}
              className="min-h-11 w-full rounded-xl bg-gradient-to-r from-[#4a5568] to-[#3b4252] text-sm font-light text-white transition-opacity active:opacity-80 disabled:opacity-40"
              onClick={handleSave}
            >
              保存
            </button>
          </div>
        </CenterModal>
      ) : null}

      <CenterModal
        open={confirmOpen}
        title="确认更改服务器"
        onClose={() => {
          if (busy) return
          setConfirmOpen(false)
        }}
        onConfirm={handleConfirmChange}
        confirmLabel="确认"
        confirmDisabled={busy}
        dismissible={!busy}
      >
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          更改服务器地址将退出当前账号，需要在新服务器重新登录。是否继续？
        </p>
      </CenterModal>

      {scanning ? (
        <ScannerOverlay
          onSuccess={handleScanSuccess}
          onCancel={() => setScanning(false)}
        />
      ) : null}
    </>
  )
}
