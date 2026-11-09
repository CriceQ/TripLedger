/**
 * @file 登录后柔和更新横幅（不打断主流程）
 */
type Props = {
  open: boolean
  versionLabel: string
  busy?: boolean
  onUpdate: () => void
  onDismiss: () => void
}

/**
 * @description 顶部极简横幅：有新版本时提示「立即更新」，可关掉继续用
 */
export default function AppUpdateBanner({
  open,
  versionLabel,
  busy = false,
  onUpdate,
  onDismiss,
}: Props) {
  if (!open) return null

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[120] flex justify-center px-3 pt-[max(0.75rem,var(--sat))]">
      <div className="pointer-events-auto flex w-full max-w-lg items-center gap-2 rounded-2xl border border-[#dbe4f0] bg-white/95 px-3 py-2.5 shadow-[0_8px_24px_rgba(15,23,42,0.08)] backdrop-blur-sm">
        <p className="min-w-0 flex-1 text-xs font-light leading-snug text-[#475569]">
          发现新版本 {versionLabel}，去更新
        </p>
        <button
          type="button"
          disabled={busy}
          className="shrink-0 rounded-full bg-[#4a5568] px-3 py-1.5 text-[11px] font-medium text-white transition-opacity active:opacity-70 disabled:opacity-50"
          onClick={onUpdate}
        >
          {busy ? '…' : '去更新'}
        </button>
        <button
          type="button"
          aria-label="关闭更新提示"
          className="shrink-0 rounded-full px-2 py-1 text-[11px] font-light text-[#94a3b8] transition-opacity active:opacity-60"
          onClick={onDismiss}
        >
          关闭
        </button>
      </div>
    </div>
  )
}
