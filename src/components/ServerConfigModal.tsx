import { Capacitor } from '@capacitor/core'
import {
  BarcodeFormat,
  BarcodeScanner,
} from '@capacitor-mlkit/barcode-scanning'
import { useEffect, useState } from 'react'
import {
  getCurrentPocketBaseUrl,
  getStoredPocketBaseUrl,
  isBlockedDeveloperPocketBaseUrl,
  needsForcedServerConfig,
  parseServerConfigQrPayload,
  POCKETBASE_DOCKER_GUIDE_URL,
  updatePocketBaseUrl,
} from '../api/pocketbase'
import CenterModal from './CenterModal'
import { showToast } from './Toast'

const lineField =
  'w-full min-w-0 rounded-lg border border-[#d4d4cf]/80 bg-[#fafaf8] px-3 py-2.5 text-sm font-light text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400/40'

type ServerConfigModalProps = {
  open: boolean
  onClose: () => void
  /** Forced first-run / blocked-host gate — cannot dismiss until a valid own URL is saved. */
  required?: boolean
  /** Called after URL saved and client rebuilt (e.g. force logout). */
  onSaved?: (url: string) => void
}

export default function ServerConfigModal({
  open,
  onClose,
  required = false,
  onSaved,
}: ServerConfigModalProps) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const canScan = Capacitor.isNativePlatform()

  useEffect(() => {
    if (!open) return
    if (required) {
      const stored = getStoredPocketBaseUrl()
      setValue(
        stored && !isBlockedDeveloperPocketBaseUrl(stored) ? stored : '',
      )
      return
    }
    setValue(getCurrentPocketBaseUrl())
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

  async function handleScan() {
    if (!canScan || busy || scanning) return
    setScanning(true)
    try {
      const permission = await BarcodeScanner.requestPermissions()
      if (permission.camera !== 'granted' && permission.camera !== 'limited') {
        showToast('需要相机权限才能扫码')
        return
      }

      const supported = await BarcodeScanner.isSupported()
      if (!supported.supported) {
        showToast('当前设备不支持扫码')
        return
      }

      const google = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()
      if (!google.available) {
        await BarcodeScanner.installGoogleBarcodeScannerModule()
      }

      const result = await BarcodeScanner.scan({
        formats: [BarcodeFormat.QrCode],
      })
      const raw = result.barcodes[0]?.rawValue?.trim() ?? ''
      if (!raw) {
        showToast('未识别到二维码')
        return
      }

      const parsed = parseServerConfigQrPayload(raw)
      setValue(parsed)
      const next = updatePocketBaseUrl(parsed)
      if (needsForcedServerConfig()) {
        throw new Error('请配置您自己的 PocketBase 服务器地址')
      }
      applySaved(next)
    } catch (error) {
      const message = error instanceof Error ? error.message : '扫码失败'
      if (!/cancel|canceled|cancelled|user/i.test(message)) {
        showToast(message)
      }
    } finally {
      setScanning(false)
    }
  }

  return (
    <CenterModal
      open={open}
      title={required ? '欢迎使用拾旅' : '配置服务器地址'}
      onClose={() => {
        if (busy || scanning || required) return
        onClose()
      }}
      onConfirm={handleSave}
      confirmLabel="保存"
      cancelLabel="取消"
      confirmDisabled={busy || scanning}
      dismissible={!required}
    >
      <div className="space-y-3 px-5 pb-2 pt-1">
        <p className="text-center text-[12px] font-light leading-relaxed text-[#787774]">
          {required
            ? '请先配置您自己的 PocketBase 服务器地址。'
            : '填写你自己的 PocketBase 根地址，例如 http://192.168.1.8:8090'}
        </p>
        <div className="flex items-center gap-2">
          <input
            className={lineField}
            type="url"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="http://你的服务器IP:8090"
            value={value}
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
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#d4d4cf]/80 bg-[#fafaf8] text-lg text-[#4a5568] transition-opacity active:opacity-70 disabled:opacity-50"
              aria-label="扫码配置"
              title="扫码配置"
              disabled={busy || scanning}
              onClick={() => {
                void handleScan()
              }}
            >
              {scanning ? '…' : '▦'}
            </button>
          ) : null}
        </div>
        {canScan ? (
          <button
            type="button"
            className="w-full text-center text-[12px] font-light text-[#787774] transition-opacity active:opacity-70 disabled:opacity-50"
            disabled={busy || scanning}
            onClick={() => {
              void handleScan()
            }}
          >
            {scanning ? '正在打开扫码…' : '📷 扫码配置（推荐）'}
          </button>
        ) : null}
        <a
          className="block text-center text-[11px] font-light text-[#9ca3af] underline-offset-2 hover:underline"
          href={POCKETBASE_DOCKER_GUIDE_URL}
          target="_blank"
          rel="noreferrer"
        >
          如何用 Docker 一键部署？
        </a>
        <p className="text-center text-[10px] font-light leading-relaxed text-[#c4c4c0]">
          部署后打开 /connect.html，用 App 扫码即可绑定
        </p>
      </div>
    </CenterModal>
  )
}
