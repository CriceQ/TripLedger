import type { Expense } from './types'

export type PayerTotal = {
  userId: string
  name: string
  isSelf: boolean
  byCurrency: Record<string, number>
}

export type SettlementTransfer = {
  fromUserId: string
  fromName: string
  toUserId: string
  toName: string
  amount: number
  currency: string
}

export type SettlementResult = {
  payers: PayerTotal[]
  transfers: SettlementTransfer[]
  totalByCurrency: Record<string, number>
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function formatName(expense: Expense, selfId: string): { userId: string; name: string; isSelf: boolean } {
  const userId = expense.createdById?.trim() || ''
  if (!userId) {
    return { userId: '', name: '未标注', isSelf: false }
  }
  if (userId === selfId) {
    return { userId, name: '我', isSelf: true }
  }
  const label = expense.createdByName?.trim() || '成员'
  return { userId, name: label, isSelf: false }
}

/** AA settlement per currency among people who recorded expenses. */
export function computeSettlement(
  expenses: Expense[],
  selfId: string,
): SettlementResult {
  const payerMap = new Map<string, PayerTotal>()
  const totalByCurrency: Record<string, number> = {}

  for (const expense of expenses) {
    const currency = (expense.currency || 'CNY').trim() || 'CNY'
    const amount = Number(expense.amount) || 0
    if (amount <= 0) continue

    const meta = formatName(expense, selfId)
    const key = meta.userId || `__unknown__:${meta.name}`
    const existing = payerMap.get(key)
    if (existing) {
      existing.byCurrency[currency] = roundMoney((existing.byCurrency[currency] || 0) + amount)
    } else {
      payerMap.set(key, {
        userId: meta.userId,
        name: meta.name,
        isSelf: meta.isSelf,
        byCurrency: { [currency]: roundMoney(amount) },
      })
    }
    totalByCurrency[currency] = roundMoney((totalByCurrency[currency] || 0) + amount)
  }

  const payers = [...payerMap.values()].sort((a, b) => {
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1
    return a.name.localeCompare(b.name, 'zh')
  })

  const known = payers.filter((p) => p.userId)
  const transfers: SettlementTransfer[] = []

  if (known.length >= 2) {
    const currencies = [...new Set(known.flatMap((p) => Object.keys(p.byCurrency)))]
    for (const currency of currencies) {
      const n = known.length
      const paid = known.map((p) => ({
        userId: p.userId,
        name: p.name,
        amount: roundMoney(p.byCurrency[currency] || 0),
      }))
      const total = roundMoney(paid.reduce((sum, p) => sum + p.amount, 0))
      if (total <= 0) continue
      const share = roundMoney(total / n)
      const deltas = paid
        .map((p) => ({ ...p, delta: roundMoney(p.amount - share) }))
        .filter((p) => Math.abs(p.delta) >= 0.01)

      const creditors = deltas
        .filter((p) => p.delta > 0)
        .map((p) => ({ ...p }))
        .sort((a, b) => b.delta - a.delta)
      const debtors = deltas
        .filter((p) => p.delta < 0)
        .map((p) => ({ ...p, delta: -p.delta }))
        .sort((a, b) => b.delta - a.delta)

      let i = 0
      let j = 0
      while (i < debtors.length && j < creditors.length) {
        const pay = Math.min(debtors[i].delta, creditors[j].delta)
        const amount = roundMoney(pay)
        if (amount >= 0.01) {
          transfers.push({
            fromUserId: debtors[i].userId,
            fromName: debtors[i].name,
            toUserId: creditors[j].userId,
            toName: creditors[j].name,
            amount,
            currency,
          })
        }
        debtors[i].delta = roundMoney(debtors[i].delta - amount)
        creditors[j].delta = roundMoney(creditors[j].delta - amount)
        if (debtors[i].delta < 0.01) i += 1
        if (creditors[j].delta < 0.01) j += 1
      }
    }
  }

  return { payers, transfers, totalByCurrency }
}

export function formatMoney(amount: number, currency: string): string {
  const value = roundMoney(amount)
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2)
  if (currency === 'CNY' || currency === '¥') return `¥${text}`
  return `${text} ${currency}`
}

export function buildSettlementCopyText(
  tripName: string,
  result: SettlementResult,
): string {
  const lines: string[] = [`【${tripName}】行程结算`]
  lines.push('')
  for (const payer of result.payers) {
    const parts = Object.entries(payer.byCurrency).map(([currency, amount]) =>
      formatMoney(amount, currency),
    )
    lines.push(`${payer.name} 支付：${parts.join(' + ') || '0'}`)
  }
  const totalParts = Object.entries(result.totalByCurrency).map(([currency, amount]) =>
    formatMoney(amount, currency),
  )
  lines.push(`合计：${totalParts.join(' + ') || '0'}`)
  lines.push('')
  if (result.transfers.length === 0) {
    lines.push('当前无需互相转账')
  } else {
    lines.push('建议转账：')
    for (const t of result.transfers) {
      const from = t.fromName === '我' ? '我' : t.fromName
      const to = t.toName === '我' ? '我' : t.toName
      if (from === '我') {
        lines.push(`我需要给 ${to} ${formatMoney(t.amount, t.currency)}`)
      } else if (to === '我') {
        lines.push(`${from} 需要给我 ${formatMoney(t.amount, t.currency)}`)
      } else {
        lines.push(`${from} 需要给 ${to} ${formatMoney(t.amount, t.currency)}`)
      }
    }
  }
  return lines.join('\n')
}
