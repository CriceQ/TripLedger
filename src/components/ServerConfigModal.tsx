import { useEffect, useState } from 'react'
import {
  getCurrentPocketBaseUrl,
  getStoredPocketBaseUrl,
  isBlockedDeveloperPocketBaseUrl,
  needsForcedServerConfig,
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

  function handleSave() {
    if (busy) return
    setBusy(true)
    try {
      const next = updatePocketBaseUrl(value)
      if (needsForcedServerConfig()) {
        throw new Error('请配置您自己的 PocketBase 服务器地址')
      }
      showToast('服务器地址已更新，请重新登录')
      onSaved?.(next)
      onClose()
    } catch (error) {
      showToast(error instanceof Error ? error.message : '保存失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <CenterModal
      open={open}
      title={required ? '欢迎使用拾旅' : '配置服务器地址'}
      onClose={() => {
        if (busy || required) return
        onClose()
      }}
      onConfirm={handleSave}
      confirmLabel="保存"
      cancelLabel="取消"
      confirmDisabled={busy}
      dismissible={!required}
    >
      <div className="space-y-3 px-5 pb-2 pt-1">
        <p className="text-center text-[12px] font-light leading-relaxed text-[#787774]">
          {required
            ? '请先配置您自己的 PocketBase 服务器地址。'
            : '填写你自己的 PocketBase 根地址，例如 http://192.168.1.8:8090'}
        </p>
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
        <a
          className="block text-center text-[11px] font-light text-[#9ca3af] underline-offset-2 hover:underline"
          href={POCKETBASE_DOCKER_GUIDE_URL}
          target="_blank"
          rel="noreferrer"
        >
          如何用 Docker 部署 PocketBase？
        </a>
        <p className="text-center text-[10px] font-light leading-relaxed text-[#c4c4c0]">
          也可参考 README 中的一键部署说明
        </p>
      </div>
    </CenterModal>
  )
}
