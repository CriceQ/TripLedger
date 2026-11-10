/**
 * @file 日常账本 · 更多菜单与导入弹层
 * @description 从 DailyLedgerPage 拆出，避免页面超过硬上限。
 */
import { useRef } from 'react'
import { DownloadIcon, UploadIcon } from '@/components/layout/icons'
import ActionSheet from '@/components/ui/ActionSheet'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'
import { downloadImportTemplate } from '@/utils/io/excel'

type Props = {
  moreOpen: boolean
  importOpen: boolean
  onCloseMore: () => void
  onOpenImport: () => void
  onCloseImport: () => void
  onExport: () => void
  onImportFile: (file: File) => void | Promise<void>
}

/** @description 更多 ActionSheet + 导入 CenterModal */
export default function DailyLedgerMoreSheets({
  moreOpen,
  importOpen,
  onCloseMore,
  onOpenImport,
  onCloseImport,
  onExport,
  onImportFile,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <>
      <input
        ref={fileInputRef}
        className="hidden"
        type="file"
        accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          onCloseImport()
          onImportFile(file)
        }}
      />

      <ActionSheet
        open={moreOpen}
        title="更多"
        onClose={onCloseMore}
        actions={[
          {
            label: '导入账单',
            icon: <UploadIcon />,
            onClick: onOpenImport,
          },
          {
            label: '导出账单',
            icon: <DownloadIcon />,
            onClick: onExport,
          },
        ]}
      />

      <CenterModal
        open={importOpen}
        title="导入账单"
        onClose={onCloseImport}
        showFooter={false}
      >
        <div className="space-y-4 px-5 pb-5 pt-1">
          <p className="text-xs font-light leading-relaxed text-gray-400">
            支持 .xlsx 或 .csv 格式，请确保符合模板规范。交通和住宿的专属信息请填入对应的列，其他分类留空即可。
          </p>
          <button
            type="button"
            className="w-full rounded-xl border border-slate-600/25 bg-transparent py-2.5 text-center text-sm font-light text-slate-600 transition-opacity active:opacity-70"
            onClick={() => {
              void (async () => {
                try {
                  const result = await downloadImportTemplate('daily')
                  if (result === 'cancelled') return
                  if (result === 'web') showToast('已开始下载')
                  else if (result === 'shared') showToast('已打开系统分享')
                } catch (error) {
                  const message =
                    error instanceof Error ? error.message : '模板下载失败'
                  if (/cancel|abort|canceled|cancelled/i.test(message)) return
                  showToast(message)
                }
              })()
            }}
          >
            下载导入模板
          </button>
          <button
            type="button"
            className="w-full rounded-xl bg-gradient-to-r from-slate-600 to-slate-700 py-2.5 text-center text-sm font-light text-white transition-opacity active:opacity-80"
            onClick={() => fileInputRef.current?.click()}
          >
            选择文件并导入
          </button>
        </div>
      </CenterModal>
    </>
  )
}
