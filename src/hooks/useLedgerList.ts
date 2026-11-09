/**
 * @file 账本列表加载与下拉刷新
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  countSpaceExpenses,
  countSpaceMembersFast,
  listSpaceMembers,
  listUserSpaces,
} from '@/api/spaces'
import { isRequestAborted } from '@/api/pocketbase'
import type { LedgerRow } from '@/components/business/ledger/types'
import { showToast } from '@/components/ui/Toast'
import { clearLongPressClickSuppress } from '@/hooks/useLongPress'

type UseLedgerListArgs = {
  userId: string
  currentSpaceId: string | null
  refreshSpaces: (preferredSpaceId?: string | null) => void | Promise<void>
}

/**
 * 把 spaces 补齐成员数、笔数、群主名后，一次性返回完整 LedgerRow[]。
 * 中间不做 setState，避免卡片标签分批出现造成 CLS。
 */
async function enrichLedgerRows(
  spaces: Awaited<ReturnType<typeof listUserSpaces>>,
  userId: string,
): Promise<LedgerRow[]> {
  return Promise.all(
    spaces.map(async (space) => {
      const [memberCount, expenseCount] = await Promise.all([
        countSpaceMembersFast(space.id),
        countSpaceExpenses(space.id),
      ])
      const ownerUserId = space.ownerId || ''
      // owner 字段缺失时：单人账本默认自己是群主（历史数据兼容）
      const isOwner =
        (ownerUserId && ownerUserId === userId) ||
        (!ownerUserId && memberCount <= 1)
      let ownerName = String(space.ownerName ?? '').trim()
      // expand.owner 偶发空名：共享账本再拉成员列表补群主展示名
      if (memberCount > 1 && !ownerName) {
        try {
          const members = await listSpaceMembers(space.id, ownerUserId || null)
          const owner = members.find((item) => item.isOwner) ?? members[0]
          ownerName = String(owner?.name ?? '').trim()
        } catch {
          // 补名失败保留空串 → UI 显示「群主：未知」，不阻断列表
        }
      }
      return {
        ...space,
        ownerName,
        // 至少显示 1，避免 count API 抖动成 0 误显示「共享 · 0人」
        memberCount: Math.max(memberCount, 1),
        expenseCount,
        isOwner,
      } satisfies LedgerRow
    }),
  )
}

/**
 * @description 拉取账本列表 + 下拉刷新；等关联数据齐了再一次性 setRows，杜绝刷新跳动
 */
export function useLedgerList({
  userId,
  currentSpaceId,
  refreshSpaces,
}: UseLedgerListArgs) {
  const [rows, setRows] = useState<LedgerRow[]>([])
  const [loading, setLoading] = useState(true)
  /** 下拉刷新开始时间：用于「刷新太快不 Toast」，避免闪一下提示 */
  const refreshStartedAt = useRef(0)
  /** 请求代数：快速连续刷新时丢弃过期响应，防列表回闪旧数据 */
  const loadGenRef = useRef(0)

  /**
   * @description
   * 拉取账本列表：membership + 人数/笔数/群主名全部算完后，只调用一次 setRows。
   * silent 模式供下拉刷新——保留旧列表直到新数据就绪，失败向上抛，由调用方 Toast。
   * @param opts.silent true 时不亮整页 loading，且错误不在此 Toast
   */
  const loadRows = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!userId) {
        setRows([])
        setLoading(false)
        return
      }
      const gen = ++loadGenRef.current
      if (!opts?.silent) setLoading(true)
      try {
        // listUserSpaces 已 expand space,space.owner，名称与群主名一次拿齐
        const spaces = await listUserSpaces(userId)
        if (gen !== loadGenRef.current) return

        const enriched = await enrichLedgerRows(spaces, userId)
        if (gen !== loadGenRef.current) return

        // 唯一写入口：完整行一次性落盘，卡片标签不会分批弹出
        setRows(enriched)
        setLoading(false)
      } catch (error) {
        if (gen !== loadGenRef.current) return
        setLoading(false)
        if (opts?.silent) throw error
        // abort 静默：切页/快速刷新常见，勿误报失败
        if (!isRequestAborted(error)) {
          showToast(error instanceof Error ? error.message : '加载账本失败')
        }
      }
    },
    [userId],
  )

  // 登录用户变化或回调重建时重新拉列表；catch 空：错误已在 loadRows 处理
  useEffect(() => {
    void loadRows().catch(() => {})
  }, [loadRows])

  /**
   * @description 下拉刷新：silent 拉列表 + 同步全局 spaces；满 350ms 才 Toast，防极速刷新闪提示
   */
  async function handlePullRefresh() {
    refreshStartedAt.current = Date.now()
    try {
      await loadRows({ silent: true })
      try {
        await refreshSpaces(currentSpaceId)
      } catch {
        // 列表已刷新；全局 Provider 同步失败可忽略
      }
      // 350ms：短于此视为无感刷新，不打扰用户
      if (Date.now() - refreshStartedAt.current >= 350) {
        showToast('数据已更新')
      }
    } catch (error) {
      if (!isRequestAborted(error)) {
        showToast('刷新失败，请检查网络')
      }
    } finally {
      // 下拉手势常触发 pointer cancel / 误武装长按抑制，清掉以免「…」要点两下
      clearLongPressClickSuppress()
      // 库 initContainer 只把 pull-down 设成 opacity:0，不恢复 visibility:hidden
      requestAnimationFrame(() => {
        document.querySelectorAll('.ledger-ptr .ptr__pull-down').forEach((node) => {
          if (!(node instanceof HTMLElement)) return
          node.style.visibility = 'hidden'
          node.style.opacity = '0'
        })
      })
    }
  }

  return {
    rows,
    setRows,
    loading,
    loadRows,
    handlePullRefresh,
  }
}
