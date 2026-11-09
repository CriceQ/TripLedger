/**
 * @file 登录后处理邀请深链 / 暂存码：确认弹窗 → 加入账本
 */
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { joinSpaceByInviteCode, type SpaceInfo } from '@/api/spaces'
import { pb } from '@/api/pocketbase'
import { showToast } from '@/components/ui/Toast'
import { labelOf } from '@/components/business/ledger/types'
import {
  clearInviteCodeFromUrl,
  consumeInviteCodeFromUrl,
  parseInviteCodeFromPayload,
  peekPendingInviteCode,
  takePendingInviteCode,
} from '@/utils/inviteLink'

type Args = {
  /** 账本 boot 完成后再弹，避免与初始化抢态 */
  enabled: boolean
  onSpaceJoined: (space: SpaceInfo) => void | Promise<void>
  /** 加入成功后切到账本 Tab，方便看到新账本 */
  onJoinedNavigate?: () => void
}

/**
 * @description 消费 URL / localStorage / 原生 appUrlOpen 中的邀请码，弹出确认后加入
 */
export function useInviteJoinFlow({ enabled, onSpaceJoined, onJoinedNavigate }: Args) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [pendingCode, setPendingCode] = useState('')
  const [busy, setBusy] = useState(false)
  const handledRef = useRef(new Set<string>())
  const onSpaceJoinedRef = useRef(onSpaceJoined)
  const onJoinedNavigateRef = useRef(onJoinedNavigate)
  onSpaceJoinedRef.current = onSpaceJoined
  onJoinedNavigateRef.current = onJoinedNavigate

  const offerCode = useCallback((raw: string | null | undefined) => {
    const code = parseInviteCodeFromPayload(String(raw ?? ''))
    if (!code) return false
    if (handledRef.current.has(code)) return false
    handledRef.current.add(code)
    setPendingCode(code)
    setConfirmOpen(true)
    return true
  }, [])

  // 登录且账本就绪后：优先 URL，再读登录前暂存（确认或取消后再清暂存）
  useEffect(() => {
    if (!enabled) return
    const fromUrl = consumeInviteCodeFromUrl()
    if (offerCode(fromUrl)) return
    offerCode(peekPendingInviteCode())
  }, [enabled, offerCode])

  // 原生：冷启动 / 外部链打开 App
  useEffect(() => {
    if (!enabled || !Capacitor.isNativePlatform()) return
    let removed = false
    let handle: { remove: () => Promise<void> } | undefined

    void CapApp.getLaunchUrl()
      .then((result) => {
        if (removed || !result?.url) return
        if (offerCode(parseInviteCodeFromPayload(result.url))) {
          clearInviteCodeFromUrl()
        }
      })
      .catch(() => {})

    void CapApp.addListener('appUrlOpen', (event) => {
      if (offerCode(parseInviteCodeFromPayload(event.url))) {
        clearInviteCodeFromUrl()
      }
    }).then((listener) => {
      if (removed) {
        void listener.remove()
        return
      }
      handle = listener
    })

    return () => {
      removed = true
      void handle?.remove()
    }
  }, [enabled, offerCode])

  function dismissConfirm() {
    if (busy) return
    takePendingInviteCode()
    handledRef.current.delete(pendingCode)
    setConfirmOpen(false)
    setPendingCode('')
  }

  async function confirmJoin() {
    const code = pendingCode.trim()
    const userId = String(pb.authStore.record?.id ?? '')
    if (!code || !userId || busy) return
    setBusy(true)
    try {
      const joined = await joinSpaceByInviteCode(userId, code)
      takePendingInviteCode()
      await onSpaceJoinedRef.current(joined)
      setConfirmOpen(false)
      setPendingCode('')
      onJoinedNavigateRef.current?.()
      showToast(`已加入「${labelOf(joined, userId)}」`)
    } catch (error) {
      const status =
        error && typeof error === 'object' && 'status' in error
          ? (error as { status?: number }).status
          : undefined
      showToast(
        status === 404 || status === 400
          ? '邀请码无效或已过期'
          : error instanceof Error
            ? error.message
            : '加入失败',
      )
    } finally {
      setBusy(false)
    }
  }

  return {
    confirmOpen,
    pendingCode,
    busy,
    dismissConfirm,
    confirmJoin,
  }
}
