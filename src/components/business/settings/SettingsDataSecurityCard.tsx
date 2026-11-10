/**
 * @file 设置 · 数据与安全（一键备份 / 恢复）
 */
import CenterModal from '@/components/ui/CenterModal'
import ImportOverlay from '@/components/ui/ImportOverlay'
import {
  cardClass,
  rowBorder,
  rowClass,
  RowIcon,
} from '@/components/business/settings/settingsShared'
import { useDataBackup } from '@/hooks/useDataBackup'

/** 备份 / 下载图标 */
function BackupIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 19h14" />
    </svg>
  )
}

/** 导入 / 上传图标 */
function RestoreIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 21V9" />
      <path d="m7 14 5-5 5 5" />
      <path d="M5 5h14" />
    </svg>
  )
}

const pillBtnClass =
  'rounded-full bg-line-soft px-3.5 py-1.5 text-xs font-light text-ink transition-opacity active:opacity-70 disabled:opacity-40'

/**
 * @description 数据与安全卡：导出完整备份 / 导入备份。
 */
export default function SettingsDataSecurityCard() {
  const backup = useDataBackup()

  return (
    <>
      <section className={cardClass}>
        <div className={`${rowClass} ${rowBorder}`}>
          <RowIcon>
            <BackupIcon />
          </RowIcon>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-light text-ink">导出完整备份</p>
            <p className="mt-0.5 text-[11px] font-light text-mute">
              JSON · 含账本、行程、账单与偏好
            </p>
          </div>
          <button
            type="button"
            className={pillBtnClass}
            disabled={backup.exportBusy || backup.restoreOpen}
            onClick={backup.openExportConfirm}
          >
            导出
          </button>
        </div>

        <div className={rowClass}>
          <RowIcon>
            <RestoreIcon />
          </RowIcon>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-light text-ink">导入备份</p>
            <p className="mt-0.5 text-[11px] font-light text-mute">
              从备份文件追加恢复数据
            </p>
          </div>
          <button
            type="button"
            className={pillBtnClass}
            disabled={backup.exportBusy || backup.restoreOpen}
            onClick={backup.pickImportFile}
          >
            导入
          </button>
        </div>
      </section>

      <input
        ref={backup.fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={backup.onImportFileChange}
      />

      <CenterModal
        open={backup.exportConfirmOpen}
        title="导出完整备份"
        confirmLabel="确认导出"
        onClose={() => backup.setExportConfirmOpen(false)}
        onConfirm={() => {
          void backup.runExport()
        }}
      >
        <p className="text-sm font-light leading-relaxed text-ink-soft">
          将导出当前所有账本、行程和账单，建议在安全网络下操作。
        </p>
      </CenterModal>

      <CenterModal
        open={backup.importConfirmOpen}
        title="确认恢复备份"
        confirmLabel="确认恢复"
        onClose={backup.cancelImportConfirm}
        onConfirm={() => {
          void backup.runRestore()
        }}
      >
        <p className="text-sm font-light leading-relaxed text-ink-soft">
          恢复备份将追加/覆盖当前账本数据，请确保这是一个安全的操作。确认恢复吗？
        </p>
      </CenterModal>

      {/* 导出：批次进度（第 X / N 笔） */}
      <ImportOverlay
        open={backup.exportBusy}
        progress={backup.exportProgress}
        total={backup.exportTotal}
        message={
          backup.exportTotal > 0
            ? `正在打包历史账单... (第 ${backup.exportProgress} / ${backup.exportTotal} 笔)`
            : '正在统计账单数量...'
        }
        doneMessage="即将弹出保存选项…"
        parsingMessage="正在统计账单数量..."
      />
      <ImportOverlay
        open={backup.restoreOpen}
        progress={backup.restoreProgress}
        total={backup.restoreTotal}
        message="正在恢复备份数据，请稍候..."
        doneMessage="恢复完成"
      />
    </>
  )
}
