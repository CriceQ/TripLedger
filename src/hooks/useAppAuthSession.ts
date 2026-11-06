/**
 * @file App 登录门闸状态：会话水合、淡入切换、会话失效
 */
import { useCallback, useEffect, useState } from 'react'
import { needsForcedServerConfig, pb } from '@/api/pocketbase'
import { hasSeenOnboarding } from '@/lib/onboardingStorage'

const GATE_FADE_MS = 420

function isVerifiedSession(): boolean {
  return pb.authStore.isValid && Boolean(pb.authStore.record?.verified)
}

/**
 * @description 根门闸会话：水合、登录淡入、引导结束、会话失效回登录
 */
export function useAppAuthSession() {
  const [authReady, setAuthReady] = useState(false)
  const [authed, setAuthed] = useState(false)
  const [needsOnboarding, setNeedsOnboarding] = useState(false)
  const [gateOpaque, setGateOpaque] = useState(true)
  const [sessionExpiredOpen, setSessionExpiredOpen] = useState(false)

  const handleSessionExpired = useCallback(() => {
    pb.authStore.clear()
    setGateOpaque(true)
    setNeedsOnboarding(false)
    setAuthed(false)
    setSessionExpiredOpen(true)
  }, [])

  const dismissSessionExpired = useCallback(() => {
    setSessionExpiredOpen(false)
  }, [])

  const enterAuthedWithFade = useCallback(() => {
    if (!isVerifiedSession()) return
    setGateOpaque(false)
    window.setTimeout(() => {
      const showGuide = !hasSeenOnboarding()
      setNeedsOnboarding(showGuide)
      setAuthed(true)
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setGateOpaque(true)
        })
      })
    }, GATE_FADE_MS)
  }, [])

  const finishOnboarding = useCallback(() => {
    setGateOpaque(false)
    window.setTimeout(() => {
      setNeedsOnboarding(false)
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setGateOpaque(true)
        })
      })
    }, GATE_FADE_MS)
  }, [])

  const logoutToLogin = useCallback(() => {
    pb.authStore.clear()
    setGateOpaque(true)
    setNeedsOnboarding(false)
    setAuthed(false)
  }, [])

  useEffect(() => {
    let cancelled = false
    let unsub = () => {}

    async function hydrateAuth() {
      if (needsForcedServerConfig()) {
        pb.authStore.clear()
        if (!cancelled) {
          setAuthed(false)
          setAuthReady(true)
        }
        return
      }

      const hadSession = pb.authStore.isValid && Boolean(pb.authStore.record?.id)
      if (pb.authStore.isValid) {
        try {
          await pb.collection('users').authRefresh()
        } catch {
          pb.authStore.clear()
          if (!cancelled && hadSession) setSessionExpiredOpen(true)
        }
      }
      if (pb.authStore.isValid && !pb.authStore.record?.verified) {
        pb.authStore.clear()
      }
      if (!cancelled) {
        const ok = isVerifiedSession()
        setAuthed(ok)
        setNeedsOnboarding(ok && !hasSeenOnboarding())
        setGateOpaque(true)
        setAuthReady(true)
      }
    }

    function bindAuthStore() {
      unsub()
      unsub = pb.authStore.onChange(() => {
        if (pb.authStore.isValid && !pb.authStore.record?.verified) {
          pb.authStore.clear()
          return
        }
        if (!isVerifiedSession()) {
          setNeedsOnboarding(false)
          setAuthed(false)
          setGateOpaque(true)
        }
      })
    }

    bindAuthStore()
    void hydrateAuth()

    function onClientChanged() {
      bindAuthStore()
      void hydrateAuth()
    }
    window.addEventListener('shilv-pb-client-changed', onClientChanged)

    return () => {
      cancelled = true
      unsub()
      window.removeEventListener('shilv-pb-client-changed', onClientChanged)
    }
  }, [])

  return {
    authReady,
    authed,
    needsOnboarding,
    gateOpaque,
    sessionExpiredOpen,
    handleSessionExpired,
    dismissSessionExpired,
    enterAuthedWithFade,
    finishOnboarding,
    logoutToLogin,
  }
}
