/**
 * @file 账本邀请码生成、倒计时与复制
 * @description
 * 邀请码与过期时间戳按账本写入 localStorage；关弹窗再开可续用未过期码。
 * 倒计时按 expireAt 绝对时间计算，避免后台节流导致秒数漂移。
 */
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { INVITE_TTL_SECONDS, refreshInviteCode } from '@/api/spaces'
import type { LedgerRow } from '@/components/business/ledger/types'
import { showToast } from '@/components/ui/Toast'

type UseLedgerInviteArgs = {
  setActionSpace: Dispatch<SetStateAction<LedgerRow | null>>
  onBeforeOpen: () => void
}

type StoredInvite = {
  code: string
  expireAt: number
}

function inviteStorageKey(spaceId: string) {
  return `invite_info_${spaceId}`
}

function readStoredInvite(spaceId: string): StoredInvite | null {
  try {
    const raw = localStorage.getItem(inviteStorageKey(spaceId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredInvite>
    const code = String(parsed.code ?? '').trim()
    const expireAt = Number(parsed.expireAt)
    if (!/^\d{6}$/.test(code) || !Number.isFinite(expireAt)) return null
    return { code, expireAt }
  } catch {
    return null
  }
}

function writeStoredInvite(spaceId: string, info: StoredInvite) {
  try {
    localStorage.setItem(inviteStorageKey(spaceId), JSON.stringify(info))
  } catch {
    // 隐私模式等写失败时仅本会话有效
  }
}

function clearStoredInvite(spaceId: string) {
  try {
    localStorage.removeItem(inviteStorageKey(spaceId))
  } catch {
    // ignore
  }
}

function secondsLeft(expireAt: number) {
  return Math.max(0, Math.floor((expireAt - Date.now()) / 1000))
}

/**
 * @description 邀请弹窗：未过期码从 localStorage 续用；刷新才强制换码
 */
export function useLedgerInvite({ setActionSpace, onBeforeOpen }: UseLedgerInviteArgs) {
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteTimeLeft, setInviteTimeLeft] = useState(INVITE_TTL_SECONDS)
  const [inviteExpired, setInviteExpired] = useState(false)
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(null)
  const expireAtRef = useRef(0)

  function applyLiveInvite(code: string, expireAt: number) {
    expireAtRef.current = expireAt
    setInviteCode(code)
    const left = secondsLeft(expireAt)
    setInviteTimeLeft(left)
    setInviteExpired(left <= 0)
  }

  /**
   * @description 向服务端申请新码，并写入 localStorage（含 expireAt）
   */
  async function mintInvite(space: LedgerRow) {
    setInviteLoading(true)
    try {
      const withCode = await refreshInviteCode(space)
      const expireAt = Date.now() + INVITE_TTL_SECONDS * 1000
      writeStoredInvite(space.id, { code: withCode.inviteCode, expireAt })
      applyLiveInvite(withCode.inviteCode, expireAt)
      setActionSpace({ ...space, ...withCode })
    } catch (error) {
      setInviteOpen(false)
      setActiveSpaceId(null)
      showToast(error instanceof Error ? error.message : '无法生成邀请码')
    } finally {
      setInviteLoading(false)
    }
  }

  /**
   * @description 打开邀请：未过期则续用缓存码；否则生成新码
   */
  async function openInvite(space: LedgerRow) {
    onBeforeOpen()
    setActionSpace(space)
    setActiveSpaceId(space.id)
    setInviteOpen(true)

    const stored = readStoredInvite(space.id)
    if (stored && stored.expireAt > Date.now()) {
      applyLiveInvite(stored.code, stored.expireAt)
      setInviteLoading(false)
      return
    }

    clearStoredInvite(space.id)
    setInviteCode('')
    setInviteTimeLeft(INVITE_TTL_SECONDS)
    setInviteExpired(false)
    expireAtRef.current = 0
    await mintInvite(space)
  }

  /**
   * @description 强制换码：清缓存后重新申请
   */
  async function refreshInvite(space: LedgerRow) {
    clearStoredInvite(space.id)
    setInviteExpired(false)
    setInviteTimeLeft(INVITE_TTL_SECONDS)
    expireAtRef.current = 0
    await mintInvite(space)
  }

  // 倒计时：按 expireAt 绝对时间重算；到 0 标为已过期，不自动换码
  useEffect(() => {
    if (!inviteOpen || inviteLoading || !inviteCode || inviteExpired) return
    if (expireAtRef.current <= 0) return

    const tick = () => {
      const left = secondsLeft(expireAtRef.current)
      setInviteTimeLeft(left)
      if (left <= 0) {
        setInviteExpired(true)
        if (activeSpaceId) clearStoredInvite(activeSpaceId)
      }
    }

    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [inviteOpen, inviteLoading, inviteCode, inviteExpired, activeSpaceId])

  /** 关弹窗：保留 localStorage，仅收起 UI */
  function closeInvite() {
    setInviteOpen(false)
    setInviteLoading(false)
    setActionSpace(null)
    setActiveSpaceId(null)
  }

  async function copyInvite() {
    if (inviteExpired || secondsLeft(expireAtRef.current) <= 0) {
      showToast('邀请码已过期，请先刷新')
      return
    }
    if (!inviteCode) return
    try {
      await navigator.clipboard.writeText(inviteCode)
      showToast('邀请码已复制')
    } catch {
      showToast(`邀请码：${inviteCode}`)
    }
  }

  return {
    inviteOpen,
    inviteCode,
    inviteLoading,
    inviteTimeLeft,
    inviteExpired,
    openInvite,
    refreshInvite,
    closeInvite,
    copyInvite,
    setInviteOpen,
  }
}
