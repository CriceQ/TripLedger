/**
 * @file 设置 · 重发邮箱验证信
 * @description 冷却截止时间存 localStorage；API 调用走 api/users，组件只渲染倒计时按钮。
 */
import { useCallback, useEffect, useState } from 'react'
import { readAuthProfile, requestEmailVerification } from '@/api/users'
import { showToast } from '@/components/ui/Toast'

/** 重发验证邮件的冷却秒数，成功发送后才开始计。 */
const VERIFY_COOLDOWN_SEC = 60
/** localStorage：冷却结束的绝对时间戳（毫秒） */
const VERIFY_COOLDOWN_KEY = 'shilv.verifyCooldownUntil'

/**
 * @description 按本地截止时间计算还要冷却多少秒
 */
function readCooldownLeft(): number {
  const raw = localStorage.getItem(VERIFY_COOLDOWN_KEY)
  const until = Number(raw)
  if (!Number.isFinite(until)) return 0
  return Math.max(0, Math.ceil((until - Date.now()) / 1000))
}

type BusyGate = {
  busy: boolean
  setBusy: (next: boolean) => void
}

/** @description 邮箱 + 冷却 + 发送验证信 */
export function useRequestEmailVerification({ busy, setBusy }: BusyGate) {
  const email = readAuthProfile().email
  const [cooldownLeft, setCooldownLeft] = useState(readCooldownLeft)
  const coolingDown = cooldownLeft > 0

  useEffect(() => {
    if (!coolingDown) return
    const timer = window.setInterval(() => {
      const left = readCooldownLeft()
      setCooldownLeft(left)
      if (left <= 0) {
        localStorage.removeItem(VERIFY_COOLDOWN_KEY)
        window.clearInterval(timer)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [coolingDown])

  const sendVerification = useCallback(async () => {
    if (!email || busy || cooldownLeft > 0) return
    setBusy(true)
    try {
      await requestEmailVerification(email)
      const until = Date.now() + VERIFY_COOLDOWN_SEC * 1000
      localStorage.setItem(VERIFY_COOLDOWN_KEY, String(until))
      setCooldownLeft(VERIFY_COOLDOWN_SEC)
      showToast('验证邮件已发送，请前往邮箱查收')
    } catch (error) {
      const text = error instanceof Error ? error.message : '发送失败'
      showToast(`发送失败：${text}`)
    } finally {
      setBusy(false)
    }
  }, [busy, cooldownLeft, email, setBusy])

  return { email, cooldownLeft, sendVerification }
}
