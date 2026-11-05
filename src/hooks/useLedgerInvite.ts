/**
 * @file 账本邀请码生成、倒计时与复制（码 / 链接）
 */
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { INVITE_TTL_SECONDS, refreshInviteCode } from '@/api/spaces'
import type { LedgerRow } from '@/components/business/ledger/types'
import { showToast } from '@/components/ui/Toast'
import { buildInviteJoinUrl } from '@/utils/inviteLink'

type UseLedgerInviteArgs = {
  setActionSpace: Dispatch<SetStateAction<LedgerRow | null>>
  onBeforeOpen: () => void
}

/**
 * @description 邀请弹窗状态：每次打开刷新码，并按 INVITE_TTL_SECONDS 倒计时
 */
export function useLedgerInvite({ setActionSpace, onBeforeOpen }: UseLedgerInviteArgs) {
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteTimeLeft, setInviteTimeLeft] = useState(INVITE_TTL_SECONDS)
  const [inviteExpired, setInviteExpired] = useState(false)

  function resetInviteCountdown() {
    setInviteTimeLeft(INVITE_TTL_SECONDS)
    setInviteExpired(false)
  }

  /**
   * @description 打开邀请：每次重新 refreshInviteCode，缩短旧码被转发的窗口
   */
  async function openInvite(space: LedgerRow) {
    onBeforeOpen()
    setActionSpace(space)
    setInviteCode('')
    resetInviteCountdown()
    setInviteOpen(true)
    setInviteLoading(true)
    try {
      const withCode = await refreshInviteCode(space)
      setInviteCode(withCode.inviteCode)
      setActionSpace({ ...space, ...withCode })
      resetInviteCountdown()
    } catch (error) {
      setInviteOpen(false)
      showToast(error instanceof Error ? error.message : '无法生成邀请码')
    } finally {
      setInviteLoading(false)
    }
  }

  // 邀请码倒计时：有码且未过期时每秒 -1；到 0 标记过期迫使对方重新生成
  useEffect(() => {
    if (!inviteOpen || inviteExpired || inviteLoading || !inviteCode) return
    const timer = window.setInterval(() => {
      setInviteTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer)
          setInviteExpired(true)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => {
      window.clearInterval(timer)
    }
  }, [inviteOpen, inviteExpired, inviteLoading, inviteCode])

  function closeInvite() {
    setInviteOpen(false)
    setInviteExpired(false)
    setInviteTimeLeft(INVITE_TTL_SECONDS)
    setActionSpace(null)
  }

  async function copyInvite() {
    if (inviteExpired) {
      showToast('邀请码已过期，请先刷新')
      return
    }
    if (!inviteCode) return
    try {
      await navigator.clipboard.writeText(inviteCode)
      showToast('已复制')
    } catch {
      showToast(`邀请码：${inviteCode}`)
    }
  }

  async function copyInviteLink() {
    if (inviteExpired) {
      showToast('邀请码已过期，请先刷新')
      return
    }
    const url = buildInviteJoinUrl(inviteCode)
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      showToast('邀请链接已复制，发给对方即可加入')
    } catch {
      showToast(url)
    }
  }

  return {
    inviteOpen,
    inviteCode,
    inviteLoading,
    inviteTimeLeft,
    inviteExpired,
    openInvite,
    closeInvite,
    copyInvite,
    copyInviteLink,
    setInviteOpen,
  }
}
