import { useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'
import { downloadImportTemplate } from '@/utils/io/excel'
import { DownloadIcon, UploadIcon } from '@/components/layout/icons'

/**
 * 足迹列表页头：账本名、人数、导出/导入，以及「管理」进多选。
 */
export function FootprintHeader({
  spaceLabel,
  memberCount,
  onExport,
  onImportFile,
  onManage,
}: {
  spaceLabel: string
  memberCount: number
  onExport: () => void
  onImportFile: (file: File) => void
  /** 进入行程多选管理模式 */
  onManage?: () => void
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importOpen, setImportOpen] = useState(false)
  const iconButton =
    'flex h-11 w-11 items-center justify-center text-[#787774] transition-colors duration-300 hover:text-[#4a5568] active:opacity-70'

  return (
    <>
      <header
        // 顶栏在足迹列表外层固定；不再 sticky，避免与下拉刷新抢滚动容器。
        // 1.75rem：无刘海安全区时的顶栏兜底；0.5rem：足迹标题比详情页更需要一点呼吸间距
        className="z-40 -mx-6 space-y-2 bg-[#f5f5f4] px-6 pb-2"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
      >
        <h1 className="font-sans text-2xl font-extralight tracking-wide text-[#37352f]">足迹</h1>
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-light text-[#9ca3af]">
            {spaceLabel || '账本'}
            {memberCount > 0 ? ` · ${memberCount}人` : ''}
          </p>
          <div className="flex shrink-0 items-center">
            <button className={iconButton} type="button" aria-label="导出" onClick={onExport}>
              <DownloadIcon />
            </button>
            <button
              className={iconButton}
              type="button"
              aria-label="导入"
              onClick={() => setImportOpen(true)}
            >
              <UploadIcon />
            </button>
            {onManage ? (
              <button
                type="button"
                aria-label="管理行程"
                className="ml-0.5 rounded-full px-2.5 py-1.5 text-xs font-light text-[#4a5568] transition-opacity active:opacity-70"
                onClick={onManage}
              >
                管理
              </button>
            ) : null}
            <input
              ref={fileInputRef}
              className="hidden"
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(event) => {
                // 先清空 input，否则连续选同一个文件不会再次触发 onChange。
                // 没有文件表示用户取消了选择，直接返回。
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                setImportOpen(false)
                onImportFile(file)
              }}
            />
          </div>
        </div>
      </header>

      <CenterModal
        open={importOpen}
        title="导入账单"
        onClose={() => setImportOpen(false)}
        showFooter={false}
      >
        <div className="space-y-4 px-5 pb-5 pt-1">
          <p className="text-xs font-light leading-relaxed text-[#9ca3af]">
            支持 .xlsx 或 .csv 格式，请确保符合模板规范。交通和住宿的专属信息请填入对应的列，其他分类留空即可。
          </p>
          <button
            type="button"
            className="w-full rounded-xl border border-[#4a5568]/25 bg-transparent py-2.5 text-center text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
            onClick={() => {
              // 先提示，再拉起下载/分享；用户取消系统面板不算失败。
              showToast(
                Capacitor.isNativePlatform()
                  ? '请在弹出的系统窗口中选择保存位置'
                  : '已开始下载',
              )
              void (async () => {
                try {
                  await downloadImportTemplate()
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
            className="w-full rounded-xl bg-gradient-to-r from-[#4a5568] to-[#3b4252] py-2.5 text-center text-sm font-light text-white transition-opacity active:opacity-80"
            onClick={() => fileInputRef.current?.click()}
          >
            选择文件并导入
          </button>
        </div>
      </CenterModal>
    </>
  )
}
