/**
 * @file 设置页邮箱未验证提示
 * @description 未验证时可重发验证信；发送与冷却逻辑在 useRequestEmailVerification。
 */
import type { Dispatch, SetStateAction } from 'react'
import { useEmailVerified } from '@/hooks/useEmailVerified'
import { useRequestEmailVerification } from '@/hooks/useRequestEmailVerification'

type SettingsVerifyBannerProps = {
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
}

/**
 * @description 邮箱未验证时的提示条。已验证或无邮箱时不渲染。
 */
export default function SettingsVerifyBanner({ busy, setBusy }: SettingsVerifyBannerProps) {
  const verified = useEmailVerified()
  const { email, cooldownLeft, sendVerification } = useRequestEmailVerification({
    busy,
    setBusy,
  })

  return email && !verified ? (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-[#fef3c7] px-4 py-3">
      <p className="min-w-0 text-sm font-light text-[#d97706]">邮箱尚未验证，部分功能可能受限</p>
      <button
        type="button"
        className="shrink-0 rounded-full bg-white/80 px-3 py-1.5 text-xs font-light text-[#d97706] disabled:opacity-60"
        disabled={busy || cooldownLeft > 0}
        onClick={() => {
          void sendVerification()
        }}
      >
        {cooldownLeft > 0 ? `${cooldownLeft}s` : '去验证'}
      </button>
    </div>
  ) : null
}
