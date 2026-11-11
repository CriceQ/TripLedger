/**
 * @file 设置 · 账户资料（昵称读写）
 * @description 把 users.update 与 authStore 同步留在 hook；UI 只展示与触发保存。
 */
import { useCallback, useState } from 'react'
import { readAuthProfile, updateDisplayName } from '@/api/users'
import { showToast } from '@/components/ui/Toast'

type BusyGate = {
  busy: boolean
  setBusy: (next: boolean) => void
}

/** @description 当前昵称 / 邮箱 + 保存昵称 */
export function useSettingsProfile({ busy, setBusy }: BusyGate) {
  const profile = readAuthProfile()
  const [userName, setUserName] = useState(profile.displayName)
  const email = profile.email
  const userId = profile.userId

  const saveDisplayName = useCallback(
    async (draft: string) => {
      const next = draft.trim()
      if (!next) {
        showToast('请输入昵称')
        return false
      }
      if (!userId || busy) return false
      if (next === userName) return true
      setBusy(true)
      try {
        const saved = await updateDisplayName(next)
        setUserName(saved)
        showToast('昵称已更新')
        return true
      } catch (error) {
        showToast(error instanceof Error ? error.message : '昵称更新失败')
        return false
      } finally {
        setBusy(false)
      }
    },
    [busy, setBusy, userId, userName],
  )

  /** 打开编辑框时的预填：占位「我」视为空 */
  const draftFromCurrent = useCallback(() => {
    const current = readAuthProfile().displayName
    return current === '我' ? '' : current
  }, [])

  return {
    email,
    userId,
    userName,
    saveDisplayName,
    draftFromCurrent,
  }
}
