/**
 * @file 版本握手失败时的阻塞提示（App 过旧 / 服务端过旧 / 无法校验）
 */
import CenterModal from '@/components/ui/CenterModal'

type Kind = 'client_older' | 'client_newer' | 'unavailable'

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
    title: '发现新版本',
    body: (c, s) =>
      `当前 App 为 v${c}，服务器为 v${s}。请更新 App 以保持数据同步。`,
    primary: '去更新',
  },
  client_newer: {
    title: '服务器版本过低',
    body: (c, s) =>
      `当前 App 为 v${c}，服务器为 v${s || '未知'}。请管理员在部署目录执行 bash tripledger.sh update 升级服务端。`,
    primary: '重新检查',
  },
  unavailable: {
    title: '无法校验服务器版本',
    body: (c) =>
      `当前 App 为 v${c}，但服务器未提供 server_version.json。请管理员执行 bash tripledger.sh update 后再试。`,
    primary: '重新检查',
  },
}

/**
 * @description 版本不一致时不可进入主界面；主按钮按 kind 更新 App 或重新握手
 */
export default function ServerVersionMismatchModal({
  open,
  kind,
  clientVersion,
  serverVersion,
  busy = false,
  onPrimary,
}: Props) {
  const copy = COPY[kind]
  return (
    <CenterModal open={open} title={copy.title} onClose={() => {}} showFooter={false}>
      <div className="space-y-5 px-5 pb-5 pt-2 text-center">
        <p className="text-sm font-light leading-relaxed text-[#9ca3af]">
          {copy.body(clientVersion, serverVersion)}
        </p>
        <button
          type="button"
          disabled={busy}
          className="min-h-11 w-full rounded-xl bg-[#4a5568] text-sm font-light text-white transition-opacity active:opacity-70 disabled:opacity-50"
          onClick={onPrimary}
        >
          {busy ? '请稍候…' : copy.primary}
        </button>
      </div>
    </CenterModal>
  )
}
