/**
 * @file 配置 PocketBase 服务器地址
 * @description
 * 原生首次启动可 required；点遮罩/失焦会尝试保存（减少「填完不知点哪」）。
 * 扫码按钮 mousedown 时设 skipBlurSaveRef，防止 input blur 抢先 save 旧值。
 */
import { Capacitor } from '@capacitor/core'
import { useEffect, useRef, useState } from 'react'
import {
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
  /** URL 写入并重建客户端后回调（如强制登出） */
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
 * @description 服务器地址配置弹窗（手动输入 / 原生扫码）
 * @param props.required 首次强制配置时预填策略不同（屏蔽开发机地址）
 * @param props.onSaved 保存成功后的副作用钩子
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
  const skipBlurSaveRef = useRef(false)
  const canScan = Capacitor.isNativePlatform()

  // 每次打开重置输入：强制模式不预填被屏蔽的开发地址
  useEffect(() => {
    if (!open) {
      setScanning(false)
      return
    }
    if (required) {
      const stored = getStoredPocketBaseUrl()
      setValue(
        stored && !isBlockedDeveloperPocketBaseUrl(stored) ? stored : '',
      )
    } else {
      setValue(getCurrentPocketBaseUrl())
    }
  }, [open, required])

  function applySaved(next: string) {
    showToast('服务器地址已更新，请重新登录')
    onSaved?.(next)
    onClose()
  }

  function handleSave() {
    if (busy || scanning) return
    setBusy(true)
    try {
      const next = updatePocketBaseUrl(value)
      // 仍落在「未配置」判定：说明写入未满足强制门闸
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
      const next = updatePocketBaseUrl(parsed)
      if (needsForcedServerConfig()) {
        throw new Error('请配置您自己的 PocketBase 服务器地址')
      }
      applySaved(next)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '扫码失败')
    }
  }

  if (!open) return null

  return (
    <>
      {!scanning ? (
        <CenterModal
          open={open}
          title="配置服务器地址"
          onClose={() => {
            if (busy || scanning) return
            // 点遮罩也尝试保存，减少漏点「完成」
            handleSave()
          }}
          showFooter={false}
          dismissible
        >
          <div className="space-y-5 px-5 pb-6 pt-1">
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
                onBlur={() => {
                  if (skipBlurSaveRef.current) {
                    skipBlurSaveRef.current = false
                    return
                  }
                  if (busy || scanning) return
                  // setTimeout(0)：等扫码按钮 click 有机会置 skip 标记
                  window.setTimeout(() => {
                    if (skipBlurSaveRef.current || busy || scanning) return
                    handleSave()
                  }, 0)
                }}
              />

              {canScan ? (
                <button
                  type="button"
                  aria-label="扫码"
                  disabled={busy}
                  className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-[#6b7280] transition-opacity active:opacity-60 disabled:opacity-40"
                  onMouseDown={(event) => {
                    // 阻止 input 失焦顺序问题：先标记跳过本次 blur save
                    event.preventDefault()
                    skipBlurSaveRef.current = true
                  }}
                  onClick={() => setScanning(true)}
                >
                  <ScanLineIcon className="h-[18px] w-[18px]" />
                </button>
              ) : null}
            </div>
          </div>
        </CenterModal>
      ) : null}

      {scanning ? (
        <ScannerOverlay
          onSuccess={handleScanSuccess}
          onCancel={() => setScanning(false)}
        />
      ) : null}
    </>
  )
}
