/**
 * @file 设置页邮箱未验证提示
 * @description 未验证时可重发验证信。冷却截止时间放在 localStorage，刷新后续倒计时。
 */
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { pb } from '@/api/pocketbase'
import { showToast } from '@/components/ui/Toast'
import { useEmailVerified } from '@/hooks/useEmailVerified'

/** 重发验证邮件的冷却秒数，成功发送后才开始计。 */
const VERIFY_COOLDOWN_SEC = 60
/** localStorage：冷却结束的绝对时间戳（毫秒），刷新后仍能续上倒计时。 */
const VERIFY_COOLDOWN_KEY = 'shilv.verifyCooldownUntil'

type SettingsVerifyBannerProps = {
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
}

/**
 * @description 按本地截止时间计算验证邮件还要冷却多少秒。
 * @returns 无记录、损坏或已过期时为 0，避免倒计时出现负数
 */
function readCooldownLeft(): number {
  const raw = localStorage.getItem(VERIFY_COOLDOWN_KEY)
  const until = Number(raw)
  // 空串、损坏或非数字：当没有冷却
  if (!Number.isFinite(until)) return 0
  // 毫秒差进一成秒，保证按钮在截止前不会提前显示「去验证」
  return Math.max(0, Math.ceil((until - Date.now()) / 1000))
}

/**
 * @description 邮箱未验证时的提示条。已验证或无邮箱时不渲染。
 */
export default function SettingsVerifyBanner({ busy, setBusy }: SettingsVerifyBannerProps) {
  const email = String(pb.authStore.record?.email ?? '')
  const verified = useEmailVerified()
  const [cooldownLeft, setCooldownLeft] = useState(readCooldownLeft)
  const coolingDown = cooldownLeft > 0

  // 冷却中每秒重读截止时间；到 0 删 key 并停表，避免过期时间戳一直留在 localStorage
  useEffect(() => {
    if (!coolingDown) return
    const timer = window.setInterval(() => {
      const left = readCooldownLeft()
      setCooldownLeft(left)
      if (left <= 0) {
        localStorage.removeItem(VERIFY_COOLDOWN_KEY)
        window.clearInterval(timer)
      }
    }, 1000) // 1 秒一跳，和按钮上的剩余秒数对齐
    return () => window.clearInterval(timer)
  }, [coolingDown])

  /**
   * 请求 PocketBase 重发验证邮件。成功才把冷却截止时间写入 localStorage。
   * 失败只 toast，不写冷却，用户可以立刻再试。
   */
  async function sendVerification() {
    if (!email || busy || cooldownLeft > 0) return
    setBusy(true)
    try {
      await pb.collection('users').requestVerification(email)
      // 秒转毫秒：存绝对截止时间，刷新后 readCooldownLeft 仍能算出剩余秒
      const until = Date.now() + VERIFY_COOLDOWN_SEC * 1000
      localStorage.setItem(VERIFY_COOLDOWN_KEY, String(until))
      setCooldownLeft(VERIFY_COOLDOWN_SEC)
      showToast('验证邮件已发送，请前往邮箱查收')
    } catch (error) {
      // requestVerification 失败：非 Error 用「发送失败」兜底，不进入冷却
      const text = error instanceof Error ? error.message : '发送失败'
      showToast(`发送失败：${text}`)
    } finally {
      setBusy(false)
    }
  }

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
