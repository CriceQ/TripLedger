/**
 * @file 当前用户资料 / 邮箱验证（PocketBase users）
 * @description 设置页与认证相关写入集中在此，禁止 UI 组件直接 pb.collection('users')。
 */
import { pb } from '@/api/pocketbase'

export type AuthProfile = {
  email: string
  userId: string
  /** 展示用昵称；空则回落「我」 */
  displayName: string
}

/** @description 从 authStore 读当前资料快照（无网络） */
export function readAuthProfile(): AuthProfile {
  const record = pb.authStore.record
  const rawName = String(record?.name ?? '').trim()
  return {
    email: String(record?.email ?? ''),
    userId: String(record?.id ?? ''),
    displayName: rawName || '我',
  }
}

/**
 * @description 更新昵称并同步 authStore
 * @throws 未登录或 PB 失败时抛出
 */
export async function updateDisplayName(name: string): Promise<string> {
  const next = name.trim()
  if (!next) throw new Error('请输入昵称')
  const userId = String(pb.authStore.record?.id ?? '').trim()
  if (!userId) throw new Error('请先登录')
  const updated = await pb.collection('users').update(userId, { name: next })
  pb.authStore.save(pb.authStore.token, updated)
  return String(updated.name ?? next).trim() || next
}

/**
 * @description 请求重发邮箱验证信
 * @throws 无邮箱或 PB 失败时抛出
 */
export async function requestEmailVerification(email: string): Promise<void> {
  const target = email.trim()
  if (!target) throw new Error('无可用邮箱')
  await pb.collection('users').requestVerification(target)
}
