/**
 * @file 账本列表加载与下拉刷新（Stale-While-Revalidate）
 * @description
 * 模块级缓存跨 Tab 保活：再次进入账本页立刻渲染缓存，后台静默校验；
 * 仅冷启动显示骨架；下拉刷新走 PTR；登出必须清缓存防串号。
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

type LoadRowsOpts = {
  /** 静默：不亮骨架；供 SWR 后台校验 / 下拉刷新 / 变更后回刷 */
  silent?: boolean
}

/** 模块级缓存：LedgerPage 随 Tab 卸载后仍保留 */
type LedgerListCache = {
  userId: string
  rows: LedgerRow[]
  hasFetched: boolean
}

let ledgerListCache: LedgerListCache = {
  userId: '',
  rows: [],
  hasFetched: false,
}

/**
 * @description 登出 / 切号时清空账本列表缓存，防止串号。
 */
export function clearLedgerListCache(): void {
  ledgerListCache = { userId: '', rows: [], hasFetched: false }
}

/**
 * @description 读当前用户可用缓存；用户不一致或未拉取过则返回 null。
 */
function readLedgerListCache(userId: string): LedgerRow[] | null {
  const id = userId.trim()
  if (!id || !ledgerListCache.hasFetched) return null
  if (ledgerListCache.userId !== id) return null
  return ledgerListCache.rows
}

/**
 * @description 写入当前用户缓存快照。
 */
function writeLedgerListCache(userId: string, rows: LedgerRow[]): void {
  const id = userId.trim()
  if (!id) return
  ledgerListCache = { userId: id, rows, hasFetched: true }
}

/**
 * @description 列表指纹：无实质变化则跳过 setState，避免无感重绘。
 */
function ledgerRowsFingerprint(rows: LedgerRow[]): string {
  return rows
    .map(
      (row) =>
        [
          row.id,
          row.name ?? '',
          row.spaceType ?? 'travel',
          row.memberCount,
          row.expenseCount,
          row.isOwner ? 1 : 0,
          row.ownerName ?? '',
          row.ownerId ?? '',
        ].join(':'),
    )
    .join('|')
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
 * @description 拉取账本列表 + 下拉刷新；SWR：有缓存先画后验，冷启动才骨架。
 */
export function useLedgerList({
  userId,
  currentSpaceId,
  refreshSpaces,
}: UseLedgerListArgs) {
  const cachedOnMount = readLedgerListCache(userId)
  const [rows, setRows] = useState<LedgerRow[]>(() => cachedOnMount ?? [])
  // 有缓存则绝不亮首屏 Loading
  const [loading, setLoading] = useState(() => !cachedOnMount)
  /** 下拉刷新开始时间：用于「刷新太快不 Toast」，避免闪一下提示 */
  const refreshStartedAt = useRef(0)
  /** 请求代数：快速连续刷新时丢弃过期响应，防列表回闪旧数据 */
  const loadGenRef = useRef(0)
  const rowsRef = useRef(rows)
  rowsRef.current = rows
  const userIdRef = useRef(userId)
  userIdRef.current = userId

  /**
   * @description
   * 拉取账本列表：membership + 人数/笔数/群主名全部算完后，只调用一次 setRows。
   * silent：保留旧列表；非 silent 且当前无行时才亮骨架。
   */
  const loadRows = useCallback(async (opts?: LoadRowsOpts) => {
    const uid = userIdRef.current
    if (!uid) {
      clearLedgerListCache()
      setRows([])
      setLoading(false)
      return
    }
    const gen = ++loadGenRef.current
    const silent = Boolean(opts?.silent)
    // 仅冷启动（无可见行）才骨架；已有缓存/旧列表时保持画面
    if (!silent && rowsRef.current.length === 0) {
      setLoading(true)
    }
    try {
      // listUserSpaces 已 expand space,space.owner，名称与群主名一次拿齐
      const spaces = await listUserSpaces(uid)
      if (gen !== loadGenRef.current) return

      const enriched = await enrichLedgerRows(spaces, uid)
      if (gen !== loadGenRef.current) return

      writeLedgerListCache(uid, enriched)

      const prev = rowsRef.current
      if (ledgerRowsFingerprint(prev) !== ledgerRowsFingerprint(enriched)) {
        setRows(enriched)
      }
      setLoading(false)
    } catch (error) {
      if (gen !== loadGenRef.current) return
      setLoading(false)
      if (silent) throw error
      // abort 静默：切页/快速刷新常见，勿误报失败
      if (!isRequestAborted(error)) {
        showToast(error instanceof Error ? error.message : '加载账本失败')
      }
    }
  }, [])

  // 进页 / 换用户：有缓存先画再静默校验；无缓存才冷启动
  useEffect(() => {
    if (!userId) {
      clearLedgerListCache()
      setRows([])
      setLoading(false)
      return
    }

    const hit = readLedgerListCache(userId)
    if (hit) {
      setRows(hit)
      setLoading(false)
      void loadRows({ silent: true }).catch(() => {})
      return
    }

    // 切到新账号或首次：清空画面并冷拉
    setRows([])
    setLoading(true)
    void loadRows().catch(() => {})
  }, [userId, loadRows])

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
