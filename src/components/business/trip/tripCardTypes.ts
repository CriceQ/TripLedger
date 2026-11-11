/**
 * @file 行程封面卡共享类型与金额/预算派生
 * @description TripCardStamp / TripCardPostcard 共用 props 与折算结果。
 */
import { useMemo } from 'react'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import { sumToBase } from '@/utils/fx'
import { stampBudgetTone } from '@/components/business/trip/TripStampMeta'
import type { CurrencyDisplayMode } from '@/utils/currencyDisplay'

/** 单张行程卡入参（与 TripCovers 组装字段一致） */
export type TripCardData = {
  name: string
  city: string
  period: string
  count: number
  totals: { currency: string; amount: number }[]
  budget: number | null
  hasPending: boolean
}

export type TripCardViewProps = {
  card: TripCardData
  empty: boolean
  selectMode: boolean
  checked: boolean
  onSelect: () => void
  onLongPress: () => void
  onToggleSelect: () => void
  onMore: () => void
}

/** 金额 / 预算派生，供两套皮肤复用 */
export type TripCardMoneyModel = {
  currencyMode: CurrencyDisplayMode
  baseCurrency: string
  primary: { currency: string; amount: number } | undefined
  secondary: { currency: string; amount: number }[]
  /** 折算后的基准币合计（有 totals 时） */
  convertedTotal: number | null
  baseTotalHint: number | null
  budget: number | null
  budgetRatio: number | null
  budgetTone: ReturnType<typeof stampBudgetTone>
  barPct: number
}

/**
 * @description 按当前汇率算出封面卡金额与预算进度。
 */
export function useTripCardMoneyModel(card: TripCardData): TripCardMoneyModel {
  const currencyMode = useCurrencyDisplayMode()
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()

  return useMemo(() => {
    const primary = card.totals[0]
    const secondary = card.totals.slice(1)
    const hasForeignTotal = card.totals.some(
      (row) =>
        row.currency.trim().toUpperCase() !== baseCurrency.trim().toUpperCase(),
    )
    const convertedTotal =
      card.totals.length > 0 ? sumToBase(card.totals, baseCurrency, rates) : null
    const baseTotalHint =
      hasForeignTotal && convertedTotal != null ? convertedTotal : null
    const budget = card.budget != null && card.budget > 0 ? card.budget : null
    const budgetRatio =
      budget != null && convertedTotal != null ? convertedTotal / budget : null
    const budgetTone = stampBudgetTone(budgetRatio)
    const barPct =
      budgetRatio == null ? 0 : Math.min(100, Math.max(0, budgetRatio) * 100)
    return {
      currencyMode,
      baseCurrency,
      primary,
      secondary,
      convertedTotal,
      baseTotalHint,
      budget,
      budgetRatio: budget != null ? budgetRatio : null,
      budgetTone,
      barPct,
    }
  }, [card.totals, card.budget, baseCurrency, rates, currencyMode])
}
