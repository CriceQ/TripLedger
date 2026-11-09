/**
 * @file 启动期版本不一致时的全屏不可关闭拦截
 * @description 盖住登录页与主界面；仅提供「立即更新 / 重新检查」。
 */
type Kind = 'client_older' | 'client_newer'

type Props = {
  open: boolean
  kind: Kind
  clientVersion: string
  serverVersion: string
  busy?: boolean
  onPrimary: () => void
}

const COPY: Record<
  Kind,
  { title: string; body: (c: string, s: string) => string; primary: string }
> = {
  client_older: {
    title: '需要更新',
    body: (_c, s) => `发现新版本 v${s || '未知'}，请更新后继续使用。`,
    primary: '立即更新',
  },
  client_newer: {
    title: '服务器版本过低',
    body: () => '服务器版本过低，请联系管理员升级服务端 Docker 镜像。',
    primary: '重新检查',
  },
}

/**
 * @description 全屏阻断层：无遮罩关闭、无返回键关闭
 */
export default function ServerVersionBlockScreen({
  open,
  kind,
  clientVersion,
  serverVersion,
  busy = false,
  onPrimary,
}: Props) {
  if (!open) return null
  const copy = COPY[kind]

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-[#f5f5f4] px-8"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="version-block-title"
    >
      <div className="w-full max-w-sm space-y-6 text-center">
        <div className="space-y-2">
          <h1
            id="version-block-title"
            className="text-xl font-medium tracking-wide text-[#1e293b]"
          >
            {copy.title}
          </h1>
          <p className="text-sm font-light leading-relaxed text-[#64748b]">
            {copy.body(clientVersion, serverVersion)}
          </p>
          <p className="text-xs font-light text-[#94a3b8]">
            本机 v{clientVersion || '—'}
            {serverVersion ? ` · 服务器 v${serverVersion}` : ''}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          className="min-h-12 w-full rounded-xl bg-[#4a5568] text-sm font-light text-white transition-opacity active:opacity-70 disabled:opacity-50"
          onClick={onPrimary}
        >
          {busy ? '请稍候…' : copy.primary}
        </button>
      </div>
    </div>
  )
}
