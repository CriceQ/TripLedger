/**
 * @file 设置 · 数据备份与恢复
 * @description 列表只保留一行入口；导出 / 导入收进「数据安全」弹窗，流程不变。
 */
import { useState } from 'react'
import CenterModal from '@/components/ui/CenterModal'
import ImportOverlay from '@/components/ui/ImportOverlay'
import {
  cardClass,
  ChevronIcon,
  iconSvgProps,
  rowClass,
  RowIcon,
  trailingClass,
} from '@/components/business/settings/settingsShared'
import { useDataBackup } from '@/hooks/useDataBackup'

/** 极简盾牌：数据安全入口 */
function ShieldIcon() {
  return (
    <svg {...iconSvgProps}>
      <path d="M12 3 4.5 6.5v5.2c0 4.6 3.2 8.1 7.5 9.3 4.3-1.2 7.5-4.7 7.5-9.3V6.5L12 3z" />
      <path d="M9.2 12.1 11 13.9l3.8-3.8" />
    </svg>
  )
}

const primaryBtnClass =
  'w-full rounded-xl bg-ink py-3 text-sm font-light text-white transition-opacity active:opacity-80 disabled:opacity-40'

/**
 * @description 单行入口 + 数据安全面板（导出 / 导入仍走原确认与遮罩）。
 */
export default function SettingsDataSecurityCard() {
  const backup = useDataBackup()
  const [panelOpen, setPanelOpen] = useState(false)
  const busy = backup.exportBusy || backup.restoreOpen

  function openExport() {
    setPanelOpen(false)
    backup.openExportConfirm()
  }

  function openImport() {
    setPanelOpen(false)
    backup.pickImportFile()
  }

  return (
    <>
      <section className={cardClass}>
        <button
          type="button"
          className={rowClass}
          disabled={busy}
          onClick={() => setPanelOpen(true)}
        >
          <RowIcon>
            <ShieldIcon />
          </RowIcon>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-light text-ink">数据备份与恢复</p>
            <p className="mt-0.5 text-[11px] font-light text-mute">
              包含全部账本、行程、账单与偏好设置
            </p>
          </div>
          <span className={trailingClass}>
            <ChevronIcon />
          </span>
        </button>
      </section>

      <CenterModal
        open={panelOpen}
        title="数据安全"
        onClose={() => setPanelOpen(false)}
        showFooter={false}
      >
        <div className="flex flex-col gap-4 px-5 pb-5 pt-1">
          <p className="text-[11px] font-light leading-relaxed text-mute">
            定期备份数据，防止服务器故障导致数据丢失。
          </p>
          <button
            type="button"
            className={primaryBtnClass}
            disabled={busy}
            onClick={openExport}
          >
            导出完整备份
          </button>
          <button
            type="button"
            className={primaryBtnClass}
            disabled={busy}
            onClick={openImport}
          >
            导入备份
          </button>
        </div>
      </CenterModal>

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
