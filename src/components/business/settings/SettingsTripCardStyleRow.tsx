/**
 * @file 设置 · 足迹卡片样式
 * @description 偏好卡一行 + 极简选项面板；写入 trip_card_style。
 */
import { useState } from 'react'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'
import {
  loadTripCardStyle,
  saveTripCardStyle,
  type TripCardStyle,
} from '@/lib/storage'
import {
  ChevronIcon,
  RowIcon,
  TripCardStyleIcon,
  labelClass,
  rowBorder,
  rowClass,
  trailingClass,
} from '@/components/business/settings/settingsShared'

const OPTIONS: { value: TripCardStyle; short: string; label: string }[] = [
  { value: 'stamp', short: '邮票风', label: '邮票风（左图右文）' },
  { value: 'postcard', short: '明信片风', label: '明信片风（全图铺满）' },
]

/**
 * @description 「足迹卡片样式」行；切换后足迹页即时换肤。
 */
export default function SettingsTripCardStyleRow() {
  const [open, setOpen] = useState(false)
  const [style, setStyle] = useState(loadTripCardStyle)
  const short =
    OPTIONS.find((option) => option.value === style)?.short ?? '邮票风'

  return (
    <>
      <button
        type="button"
        className={`${rowClass} ${rowBorder}`}
        onClick={() => setOpen(true)}
      >
        <RowIcon>
          <TripCardStyleIcon />
        </RowIcon>
        <span className={labelClass}>足迹卡片样式</span>
        <span className={trailingClass}>
          {short}
          <ChevronIcon />
        </span>
      </button>

      <CenterModal
        open={open}
        title="足迹卡片样式"
        onClose={() => setOpen(false)}
        showFooter={false}
      >
        <div className="px-5 pb-4 pt-1">
          <ul className="flex flex-col">
            {OPTIONS.map((option) => {
              const selected = option.value === style
              return (
                <li key={option.value}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between border-b border-line-soft py-3.5 text-left last:border-b-0 active:opacity-70"
                    onClick={() => {
                      if (option.value === style) return
                      setStyle(option.value)
                      saveTripCardStyle(option.value)
                      showToast(`已切换为${option.short}`)
                      setOpen(false)
                    }}
                  >
                    <span
                      className={`text-sm font-light ${
                        selected ? 'text-ink-deep' : 'text-mute-warm'
                      }`}
                    >
                      {option.label}
                    </span>
                    {selected ? (
                      <span className="text-xs font-light text-ink">已选</span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </CenterModal>
    </>
  )
}
