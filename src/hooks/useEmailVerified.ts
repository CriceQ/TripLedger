/**
 * @file 邮箱验证状态钩子
 * @description
 * 登录后 PB authRule 可能要求 verified=true。本钩子在挂载、回前台、authStore 变更时
 * 尝试 authRefresh，把最新 verified 同步到 UI（设置页「去验证」等）。
 * 离线 refresh 失败时保留缓存标志，避免闪成「未验证」。
 */
import { useEffect, useState } from 'react'
import { pb } from '../api/pocketbase'

/**
 * @description 订阅当前用户邮箱是否已验证
 * @returns verified 布尔值（未登录为 false）
 */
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
        // 拉取服务端最新用户记录（含 verified）
        await pb.collection('users').authRefresh()
      } catch {
        // 弱网/离线：不把 verified 打成 false，沿用本地缓存
      }
      if (!cancelled) setVerified(Boolean(pb.authStore.record?.verified))
    }

    void refresh()

    function onVisible() {
      // 用户从邮件 App 回来点开时再刷一次，及时去掉「待验证」条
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
