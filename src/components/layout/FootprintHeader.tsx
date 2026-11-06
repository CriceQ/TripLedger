/**
 * @file 足迹列表页头
 * @description 三行层级：标题+新建主操作 / 账本信息+低频图标 /（列表辅助在 TripCovers）
 */
import { useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import CreateTripModal from '@/components/business/trip/CreateTripModal'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'
import { downloadImportTemplate } from '@/utils/io/excel'
import { DownloadIcon, UploadIcon } from '@/components/layout/icons'

type FootprintHeaderProps = {
  spaceLabel: string
  memberCount: number
  onExport: () => void
  onImportFile: (file: File) => void
  onManage?: () => void
  onCreateTrip: (name: string, budget?: number | null) => void
}

const toolBtn =
  'flex h-8 w-8 items-center justify-center rounded-full text-[#9ca3af] transition-opacity active:opacity-60'

function ManageIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 6h11" />
      <path d="M9 12h11" />
      <path d="M9 18h11" />
      <path d="M4 6h.01" />
      <path d="M4 12h.01" />
      <path d="M4 18h.01" />
    </svg>
  )
}

/** @description 足迹顶栏：主操作醒目，导入导出管理收为小图标。 */
export function FootprintHeader({
  spaceLabel,
  memberCount,
  onExport,
  onImportFile,
  onManage,
  onCreateTrip,
}: FootprintHeaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [creating, setCreating] = useState(false)

  return (
    <>
      <header
        className="z-40 -mx-6 space-y-3 bg-[#f5f5f4] px-6 pb-3"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
      >
        {/* 第一行：标题 + 主操作 */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-sans text-2xl font-extralight tracking-wide text-[#37352f]">足迹</h1>
          <button
            type="button"
            aria-label="新建行程"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#4a5568] px-3.5 py-1.5 text-sm font-medium text-white transition-opacity active:opacity-80"
            onClick={() => setCreating(true)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            新建行程
          </button>
        </div>

        {/* 第二行：账本信息 + 低频工具图标 */}
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-light text-[#9ca3af]">
            {spaceLabel || '账本'}
            {memberCount > 0 ? ` · ${memberCount}人` : ''}
          </p>
          <div className="flex shrink-0 items-center gap-0.5">
            <button className={toolBtn} type="button" aria-label="导出" onClick={onExport}>
              <DownloadIcon />
            </button>
            <button
              className={toolBtn}
              type="button"
              aria-label="导入"
              onClick={() => setImportOpen(true)}
            >
              <UploadIcon />
            </button>
            {onManage ? (
              <button className={toolBtn} type="button" aria-label="管理行程" onClick={onManage}>
                <ManageIcon />
              </button>
            ) : null}
            <input
              ref={fileInputRef}
              className="hidden"
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(event) => {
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

      <CreateTripModal
        open={creating}
        onClose={() => setCreating(false)}
        onConfirm={(name, budget) => {
          onCreateTrip(name, budget)
          showToast('行程已创建')
        }}
      />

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
