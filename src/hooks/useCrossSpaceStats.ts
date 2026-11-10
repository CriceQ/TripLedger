/**
 * @file 跨账本全局统计：弹窗打开时打服务端聚合接口，前端仅做汇率折算
 */
import { useEffect, useMemo, useState } from 'react'
import { fetchCrossSpaceStats } from '@/api/stats/crossSpace'
import { isRequestAborted } from '@/api/pocketbase'
import { ledgerDisplayTitle, type LedgerRow } from '@/components/business/ledger/types'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import { ensureGlobalExchangeRates } from '@/utils/fetchExchangeRate'
import {
  aggregateCrossSpaceFromServer,
  monthCutoffIso,
  type CrossSpaceStatsResult,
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

/** PB / 网络失败文案 → 可读中文 */
function humanizeLoadError(err: unknown): string {
  const raw =
    err instanceof Error && err.message.trim() ? err.message.trim() : ''
  if (!raw || /^something went wrong\.?$/i.test(raw)) {
    return '加载失败，请稍后重试'
  }
  if (/404|wasn't found|route.*not/i.test(raw)) {
    return '服务器尚未启用统计接口，请升级并挂载 pb_hooks 后重试'
  }
  return raw
}

/**
 * @description 仅在 open 时请求 `/api/stats/cross-space`；近半年由服务端默认裁剪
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
  const [payload, setPayload] = useState<Awaited<
    ReturnType<typeof fetchCrossSpaceStats>
  > | null>(null)

  const spaceKey = spaces.map((s) => s.id).join(',')
  const metas = useMemo(
    () =>
      spaces.map((space) => ({
        spaceId: space.id,
        name: ledgerDisplayTitle(space, userId),
      })),
    [spaces, userId],
  )

  useEffect(() => {
    if (!open) return

    let cancelled = false
    setStatus('loading')
    setError(null)

    async function load() {
      try {
        await ensureGlobalExchangeRates(false)
        if (cancelled) return
        const next = await fetchCrossSpaceStats({
          spaceIds: spaces.map((s) => s.id),
          startDate: monthCutoffIso(6),
        })
        if (cancelled) return
        setPayload(next)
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
      status === 'ready' && payload
        ? aggregateCrossSpaceFromServer(payload, metas, baseCurrency, rates)
        : EMPTY_STATS,
    [status, payload, metas, baseCurrency, rates],
  )

  return { status, error, baseCurrency, stats }
}
