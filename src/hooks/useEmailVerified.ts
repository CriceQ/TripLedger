import { useEffect, useState } from 'react'
import { pb } from '../api/pocketbase'

export function useEmailVerified() {
  const [verified, setVerified] = useState(() => Boolean(pb.authStore.record?.verified))

  useEffect(() => {
    let cancelled = false

    async function refresh() {
      if (!pb.authStore.isValid) {
        if (!cancelled) setVerified(false)
        return
      }
      try {
        await pb.collection('users').authRefresh()
      } catch {
        // keep cached flag when offline
      }
      if (!cancelled) setVerified(Boolean(pb.authStore.record?.verified))
    }

    void refresh()

    function onVisible() {
      if (document.visibilityState === 'visible') void refresh()
    }

    const unsub = pb.authStore.onChange(() => {
      setVerified(Boolean(pb.authStore.record?.verified))
    })
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)

    return () => {
      cancelled = true
      unsub()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [])

  return verified
}
