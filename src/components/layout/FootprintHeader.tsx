/**
 * @file 足迹列表页头
 * @description 三行层级：标题+搜索/新建 / 账本信息+低频图标；搜索展开时隐藏工具按钮
 */
import { useRef, useState } from 'react'
import CreateTripModal from '@/components/business/trip/CreateTripModal'
import CenterModal from '@/components/ui/CenterModal'
import {
  HeaderActionGroup,
  HeaderCreateButton,
  InlineSearchField,
  SearchToggle,
} from '@/components/ui/InlineSearch'
import { showToast } from '@/components/ui/Toast'
import { downloadImportTemplate } from '@/utils/io/excel'
import { DownloadIcon, UploadIcon } from '@/components/layout/icons'

type FootprintHeaderProps = {
  spaceLabel: string
  memberCount: number
  onExport: () => void
  onImportFile: (file: File) => void | Promise<void>
  onManage?: () => void
  onCreateTrip: (name: string, budget?: number | null) => void
  /** 日常账本隐藏「新建行程」；仅旅行显示 */
  showCreateTrip?: boolean
  searchOpen: boolean
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  onOpenSearch: () => void
  onCancelSearch: () => void
}

const toolBtn =
  'flex h-8 w-8 items-center justify-center rounded-full text-mute-soft transition-opacity active:opacity-60'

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
  showCreateTrip = true,
  searchOpen,
  searchQuery,
  onSearchQueryChange,
  onOpenSearch,
  onCancelSearch,
}: FootprintHeaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [creating, setCreating] = useState(false)

  return (
    <>
      <header
        className="z-40 -mx-6 space-y-3 bg-canvas px-6 pb-3"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
      >
        <div className="flex items-center justify-between gap-3">
          {searchOpen ? (
            <InlineSearchField
              query={searchQuery}
              placeholder={
                showCreateTrip ? '搜索行程或城市' : '搜索月份'
              }
              onChange={onSearchQueryChange}
              onCancel={onCancelSearch}
            />
          ) : (
            <>
              <h1 className="min-w-0 font-sans text-2xl font-extralight tracking-wide text-ink-body">
                足迹
              </h1>
              <HeaderActionGroup>
                <SearchToggle onClick={onOpenSearch} />
                {showCreateTrip ? (
                  <HeaderCreateButton
                    label="新建行程"
                    aria-label="新建行程"
                    onClick={() => setCreating(true)}
                  />
                ) : null}
              </HeaderActionGroup>
            </>
          )}
        </div>

        {!searchOpen ? (
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-sm font-light text-mute-soft">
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
                <button
                  className={toolBtn}
                  type="button"
                  aria-label="管理行程"
                  onClick={onManage}
                >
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
        ) : null}
      </header>

      {showCreateTrip ? (
        <CreateTripModal
          open={creating}
          onClose={() => setCreating(false)}
          onConfirm={(name, budget) => {
            onCreateTrip(name, budget)
            showToast('行程已创建')
          }}
        />
      ) : null}

      <CenterModal
        open={importOpen}
        title="导入账单"
        onClose={() => setImportOpen(false)}
        showFooter={false}
      >
        <div className="space-y-4 px-5 pb-5 pt-1">
          <p className="text-xs font-light leading-relaxed text-mute-soft">
            支持 .xlsx 或 .csv 格式，请确保符合模板规范。交通和住宿的专属信息请填入对应的列，其他分类留空即可。
          </p>
          <button
            type="button"
            className="w-full rounded-xl border border-ink/25 bg-transparent py-2.5 text-center text-sm font-light text-ink transition-opacity active:opacity-70"
            onClick={() => {
              void (async () => {
                try {
                  const result = await downloadImportTemplate('travel')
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
            className="w-full rounded-xl bg-gradient-to-r from-ink to-[#3b4252] py-2.5 text-center text-sm font-light text-white transition-opacity active:opacity-80"
            onClick={() => fileInputRef.current?.click()}
          >
            选择文件并导入
          </button>
        </div>
      </CenterModal>
    </>
  )
}
