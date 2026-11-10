/**
 * @file 退出登录时清理本机会泄露给下一用户的草稿与会话缓存
 * @description
 * 只清草稿 / 离线暂存 / 当前账本与本地账单镜像；保留服务器地址与「记住的邮箱」。
 * 绝不读写密码。
 */
import { clearAllExpenseDrafts } from '@/components/business/expense/expenseDraftStorage'
import { saveCurrentSpaceId } from '@/api/spaces/labels'
import { clearPendingAuth } from '@/hooks/usePendingAuth'
import { clearLedgerListCache } from '@/hooks/useLedgerList'
import { saveCurrentTrip, saveExpenses, saveProtectMyExpenses } from '@/lib/storage'

const PENDING_EXPENSES_KEY = 'pending_expenses'
const TRIP_NAMES_KEY = 'travel-trip-names'
const VERIFY_COOLDOWN_KEY = 'shilv.verifyCooldownUntil'

/**
 * @description 退出登录后调用：清空草稿、pending、本地账单镜像与账本会话缓存。
 */
export function clearLogoutLocalCaches(): void {
  clearAllExpenseDrafts()
  clearLedgerListCache()
  clearPendingAuth()
  saveExpenses([])
  saveCurrentTrip(null)
  saveCurrentSpaceId(null)
  saveProtectMyExpenses(false)
  try {
    localStorage.removeItem(PENDING_EXPENSES_KEY)
    localStorage.removeItem(TRIP_NAMES_KEY)
    localStorage.removeItem(VERIFY_COOLDOWN_KEY)
  } catch {
    /* ignore quota / private mode */
  }
}
