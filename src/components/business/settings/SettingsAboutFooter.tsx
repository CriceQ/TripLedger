/**
 * @file 设置页底部关于拾旅极简署名
 * @description 版本号下方：开源仓库（可点开浏览器）、开发者、MIT 一行说明。
 */
import { Browser } from '@capacitor/browser'
import {
  DEVELOPER_NAME,
  OPEN_SOURCE_HOST_PATH,
  OPEN_SOURCE_URL,
} from '@/config/about'

type SettingsAboutFooterProps = {
  versionLabel: string
}

async function openOpenSourceRepo() {
  try {
    await Browser.open({ url: OPEN_SOURCE_URL })
  } catch {
    window.open(OPEN_SOURCE_URL, '_blank', 'noopener,noreferrer')
  }
}

/**
 * @description 安静的浅灰署名块，不抢设置页主内容。
 */
export default function SettingsAboutFooter({
  versionLabel,
}: SettingsAboutFooterProps) {
  return (
    <div className="mx-auto w-full max-w-[20rem] space-y-2">
      <p className="text-center text-xs font-light text-[#94a3b8]">
        {`拾旅 ${versionLabel}`}
      </p>

      <div className="overflow-hidden rounded-lg">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 border-b border-gray-100 py-2.5 text-left active:opacity-70"
          onClick={() => {
            void openOpenSourceRepo()
          }}
        >
          <span className="shrink-0 text-xs font-light text-[#94a3b8]">开源仓库</span>
          <span className="min-w-0 truncate text-right text-xs font-light text-[#94a3b8]">
            {OPEN_SOURCE_HOST_PATH}
          </span>
        </button>

        <div className="flex w-full items-center justify-between gap-3 py-2.5">
          <span className="shrink-0 text-xs font-light text-[#94a3b8]">开发者</span>
          <span className="min-w-0 truncate text-right text-xs font-light text-[#94a3b8]">
            {DEVELOPER_NAME}
          </span>
        </div>
      </div>

      <p className="pt-1 text-center text-[10px] font-light leading-relaxed text-[#94a3b8]">
        拾旅 · 旅行记账 · 基于 MIT 协议开源
      </p>
    </div>
  )
}
