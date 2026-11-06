/**
 * @file 用户偏好（云端 users 字段）
 * @description 「保护我的账单」读写 PocketBase，并在本地留一份缓存。
 */
import { pb } from '@/api/pocketbase'
import {
  loadProtectMyExpenses,
  saveProtectMyExpenses,
} from '@/lib/storage'

/**
 * @description 当前登录用户是否开启账单保护。优先 authStore，其次本地缓存。
 */
export function readProtectMyExpenses(): boolean {
  const fromAuth = pb.authStore.record?.protectMyExpenses
  if (typeof fromAuth === 'boolean') return fromAuth
  return loadProtectMyExpenses()
}

/**
 * @description 更新云端 protectMyExpenses，同步 authStore 与本地缓存。
 * @throws PB update 失败时抛出，调用方 toast
 */
export async function updateProtectMyExpenses(enabled: boolean): Promise<void> {
  const userId = String(pb.authStore.record?.id ?? '').trim()
  if (!userId) throw new Error('请先登录')
  const updated = await pb.collection('users').update(userId, {
    protectMyExpenses: enabled,
  })
  pb.authStore.save(pb.authStore.token, updated)
  saveProtectMyExpenses(enabled)
}

/**
 * @description 实时读取某用户是否开启账单保护（解决列表 expand 缓存过期）。
 * @throws 无权限 / 网络失败时抛出，由调用方决定拦截或提示
 */
export async function fetchUserProtectMyExpenses(userId: string): Promise<boolean> {
  const id = userId.trim()
  if (!id) return false
  const selfId = String(pb.authStore.record?.id ?? '').trim()
  if (id === selfId) {
    return readProtectMyExpenses()
  }
  const record = await pb.collection('users').getOne(id, {
    fields: 'id,protectMyExpenses',
    requestKey: `user-protect:${id}`,
  })
  return Boolean(record.protectMyExpenses)
}
