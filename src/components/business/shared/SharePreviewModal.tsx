/**
 * @file 汇总卡片分享预览弹窗
 * @description 长按截图后先预览，确认后再调起系统分享。
 */
import CenterModal from '@/components/ui/CenterModal'

type Props = {
  open: boolean
  previewImage: string | null
  sharing?: boolean
  onClose: () => void
  onShare: () => void
}

export default function SharePreviewModal({
  open,
  previewImage,
  sharing = false,
  onClose,
  onShare,
}: Props) {
  return (
    <CenterModal
      open={open}
      title="分享行程账单"
      onClose={onClose}
      showFooter={false}
    >
      <div className="flex flex-col gap-4 px-5 pb-5 pt-1">
        {previewImage ? (
          <img
            src={previewImage}
            alt="行程汇总海报预览"
            className="w-full rounded-2xl border border-[#e8e8e3] object-contain shadow-[0_2px_10px_rgba(0,0,0,0.04)]"
          />
        ) : (
          <div className="flex h-40 items-center justify-center rounded-2xl bg-[#f3f4f6] text-sm font-light text-[#9ca3af]">
            海报生成中…
          </div>
        )}

        <div className="flex w-full gap-3">
          <button
            type="button"
            className="w-1/2 rounded-xl bg-[#f3f4f6] py-3 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70 disabled:opacity-40"
            disabled={sharing}
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="w-1/2 rounded-xl bg-[#4a5568] py-3 text-sm font-light text-white transition-opacity active:opacity-80 disabled:opacity-40"
            disabled={!previewImage || sharing}
            onClick={onShare}
          >
            {sharing ? '分享中…' : '分享'}
          </button>
        </div>
      </div>
    </CenterModal>
  )
}
