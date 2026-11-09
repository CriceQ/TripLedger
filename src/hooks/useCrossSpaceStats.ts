/**
 * @file 跨账本全局统计：弹窗打开时并发拉取近半年账单并聚合
 */
import { useEffect, useMemo, useState } from 'react'
import { fetchExpenses } from '@/api/expenses'
import { isRequestAborted } from '@/api/pocketbase'
import { ledgerDisplayTitle, type LedgerRow } from '@/components/business/ledger/types'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import { ensureGlobalExchangeRates } from '@/utils/fetchExchangeRate'
import {
  aggregateCrossSpaceStats,
  monthCutoffIso,
  type CrossSpaceStatsResult,
  type SpaceExpenseBundle,
} from '@/utils/crossSpaceStats'

export type CrossSpaceLoadStatus = 'idle' | 'loading' | 'ready' | 'error'

type UseCrossSpaceStatsResult = {
  status: CrossSpaceLoadStatus
  error: string | null
  baseCurrency: string
  stats: CrossSpaceStatsResult
}

const EMPTY_STATS: CrossSpaceStatsResult = {
  pie: [],
  trend: [],
  series: [],
  grandTotal: 0,
  skippedMissingRate: false,
  isEmpty: true,
}

/** PB 默认英文失败文案 → 可读中文 */
function humanizeLoadError(err: unknown): string {
  const raw =
    err instanceof Error && err.message.trim() ? err.message.trim() : ''
  if (!raw || /^something went wrong\.?$/i.test(raw)) {
    return '加载失败，请稍后重试'
  }
  return raw
}

/**
 * @description 仅在 open 时拉取；近半年在客户端裁剪（避免服务端 date 过滤兼容问题）
 */
export function useCrossSpaceStats(
  open: boolean,
  spaces: LedgerRow[],
  userId: string,
): UseCrossSpaceStatsResult {
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()
  const [status, setStatus] = useState<CrossSpaceLoadStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [bundles, setBundles] = useState<SpaceExpenseBundle[]>([])

  const spaceKey = spaces.map((s) => s.id).join(',')

  useEffect(() => {
    if (!open) return

    let cancelled = false
    setStatus('loading')
    setError(null)

    async function load() {
      try {
        await ensureGlobalExchangeRates(false)
        if (cancelled) return
        const cutoff = monthCutoffIso(6)
        const next = await Promise.all(
          spaces.map(async (space) => {
            // 与记账页同一拉取路径；近半年在本地裁，避开部分环境下 date 过滤 400
            const all = await fetchExpenses(space.id, {
              requestKey: `cross-stats:${space.id}`,
            })
            const expenses = all.filter(
              (row) => String(row.date ?? '').slice(0, 10) >= cutoff,
            )
            return {
              spaceId: space.id,
              name: ledgerDisplayTitle(space, userId),
              expenses,
            } satisfies SpaceExpenseBundle
          }),
        )
        if (cancelled) return
        setBundles(next)
        setStatus('ready')
      } catch (err) {
        if (cancelled || isRequestAborted(err)) return
        setError(humanizeLoadError(err))
        setStatus('error')
      }
    }

    void load()
    return () => {
      cancelled = true
    }
    // spaceKey 代表账本集合；spaces 本体不放入依赖以免引用抖动重复请求
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, spaceKey, userId])

  const stats = useMemo(
    () =>
      status === 'ready'
        ? aggregateCrossSpaceStats(bundles, baseCurrency, rates)
        : EMPTY_STATS,
    [status, bundles, baseCurrency, rates],
  )

  return { status, error, baseCurrency, stats }
}
