/**
 * @file settlement.ts — 行程 AA 结算
 * @description
 * 按币种汇总实付 → 人均（向下取整到分）→ 展示净收支 → 最简转账。
 * 人均展示用 floor；转账侧把「总额 − 人均×人数」的余分补给欠款方，
 * 确保垫付者分文不差收回（避免 6472/3 这类 1 分窟窿）。
 * 不做跨币种汇率折算；外币仅作备注。
 */
import type { Expense } from '@/types'
import { loadCurrencyDisplayMode } from '@/lib/storage'
import {
  formatAmountWithCurrency,
  type CurrencyDisplayMode,
} from '@/utils/currencyDisplay'

/** 某个付款人在各币种下的实付合计 */
export type PayerTotal = {
  userId: string
  name: string
  isSelf: boolean
  byCurrency: Record<string, number>
}

/** 可识别成员的展示用净收支（paid − 人均；>0 应收，<0 应付） */
export type PayerBalance = {
  userId: string
  name: string
  isSelf: boolean
  /** 各币种净额（未做转账余分调整，供推导展示） */
  netByCurrency: Record<string, number>
}

/** 一笔建议转账：欠款人 → 垫付人 */
export type SettlementTransfer = {
  fromUserId: string
  fromName: string
  toUserId: string
  toName: string
  amount: number
  currency: string
}

/** 结算结果 */
export type SettlementResult = {
  payers: PayerTotal[]
  /** 可识别成员的净收支（与人均同口径，未含转账余分） */
  balances: PayerBalance[]
  transfers: SettlementTransfer[]
  totalByCurrency: Record<string, number>
  /** 各币种人均应承担（向下取整到分，供展示） */
  shareByCurrency: Record<string, number>
  expenseCount: number
  participantCount: number
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function toCents(value: number): number {
  return Math.round(roundMoney(value) * 100)
}

function fromCents(cents: number): number {
  return cents / 100
}

/** CNY 优先，其余按币种码排序 */
export function orderedCurrencyEntries(
  map: Record<string, number>,
): [string, number][] {
  return Object.entries(map).sort(([a], [b]) => {
    const aCny = a === 'CNY' || a === '¥'
    const bCny = b === 'CNY' || b === '¥'
    if (aCny !== bCny) return aCny ? -1 : 1
    return a.localeCompare(b)
  })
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

/**
 * @description
 * 按币种 AA。人均展示用 floor(total/n)；净收支 = 实付 − 人均。
 * 转账前把「totalCents − baseShare×n」的余分加到欠款方（欠得少的优先），
 * 再贪心配对，保证应收合计 = 应付合计。
 */
export function computeSettlement(
  expenses: Expense[],
  selfId: string,
): SettlementResult {
  const payerMap = new Map<string, PayerTotal>()
  const totalByCurrency: Record<string, number> = {}
  let expenseCount = 0

  for (const expense of expenses) {
    const currency = (expense.currency || 'CNY').trim() || 'CNY'
    const amount = Number(expense.amount) || 0
    if (amount <= 0) continue
    expenseCount += 1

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
  const shareByCurrency: Record<string, number> = {}
  const balanceMap = new Map<string, PayerBalance>()

  for (const p of known) {
    balanceMap.set(p.userId, {
      userId: p.userId,
      name: p.name,
      isSelf: p.isSelf,
      netByCurrency: {},
    })
  }

  if (known.length >= 2) {
    const currencies = [
      ...new Set([
        ...Object.keys(totalByCurrency),
        ...known.flatMap((p) => Object.keys(p.byCurrency)),
      ]),
    ]
    for (const currency of currencies) {
      const n = known.length
      const paid = known.map((p) => ({
        userId: p.userId,
        name: p.name,
        paidCents: toCents(p.byCurrency[currency] || 0),
      }))
      const totalCents = paid.reduce((sum, p) => sum + p.paidCents, 0)
      if (totalCents <= 0) continue

      // 人均向下取整到分；余分单独处理，避免展示人均×人数丢 1 分
      const baseShareCents = Math.floor(totalCents / n)
      let remCents = totalCents - baseShareCents * n
      shareByCurrency[currency] = fromCents(baseShareCents)

      // 展示用净收支（未加余分）
      const rows = paid.map((p) => {
        const displayNetCents = p.paidCents - baseShareCents
        const bal = balanceMap.get(p.userId)
        if (bal) bal.netByCurrency[currency] = fromCents(displayNetCents)
        return {
          userId: p.userId,
          name: p.name,
          // 转账用 delta（分）：先等于展示净收支，再把 rem 摊到欠款方
          deltaCents: displayNetCents,
        }
      })

      // 把余分加到欠款方（delta 更负）：欠得少的优先，名字稳定打平
      const debtorIdx = rows
        .map((row, index) => ({ index, row }))
        .filter((x) => x.row.deltaCents < 0)
        .sort((a, b) => {
          const byAbs = Math.abs(a.row.deltaCents) - Math.abs(b.row.deltaCents)
          if (byAbs !== 0) return byAbs
          return a.row.name.localeCompare(b.row.name, 'zh')
        })
      for (const { index } of debtorIdx) {
        if (remCents <= 0) break
        rows[index].deltaCents -= 1
        remCents -= 1
      }
      // 若无人欠款（极端），余分扣最大应收方，保证零和
      if (remCents > 0) {
        const creditorIdx = rows
          .map((row, index) => ({ index, row }))
          .filter((x) => x.row.deltaCents > 0)
          .sort((a, b) => b.row.deltaCents - a.row.deltaCents)
        for (const { index } of creditorIdx) {
          if (remCents <= 0) break
          rows[index].deltaCents -= 1
          remCents -= 1
        }
      }

      const creditors = rows
        .filter((p) => p.deltaCents > 0)
        .map((p) => ({ ...p }))
        .sort((a, b) => b.deltaCents - a.deltaCents)
      const debtors = rows
        .filter((p) => p.deltaCents < 0)
        .map((p) => ({ ...p, deltaCents: -p.deltaCents }))
        .sort((a, b) => b.deltaCents - a.deltaCents)

      let i = 0
      let j = 0
      while (i < debtors.length && j < creditors.length) {
        const payCents = Math.min(debtors[i].deltaCents, creditors[j].deltaCents)
        if (payCents >= 1) {
          transfers.push({
            fromUserId: debtors[i].userId,
            fromName: debtors[i].name,
            toUserId: creditors[j].userId,
            toName: creditors[j].name,
            amount: fromCents(payCents),
            currency,
          })
        }
        debtors[i].deltaCents -= payCents
        creditors[j].deltaCents -= payCents
        if (debtors[i].deltaCents <= 0) i += 1
        if (creditors[j].deltaCents <= 0) j += 1
      }
    }
  } else if (known.length === 1) {
    for (const [currency, total] of Object.entries(totalByCurrency)) {
      shareByCurrency[currency] = roundMoney(total)
      const only = known[0]
      const bal = balanceMap.get(only.userId)
      if (bal) bal.netByCurrency[currency] = 0
    }
  }

  // 余额列表顺序与 payers 中可识别成员一致
  const balances = known
    .map((p) => balanceMap.get(p.userId))
    .filter((b): b is PayerBalance => Boolean(b))

  return {
    payers,
    balances,
    transfers,
    totalByCurrency,
    shareByCurrency,
    expenseCount,
    participantCount: known.length,
  }
}

/** 按当前偏好格式化金额（结算 UI / 复制共用） */
export function formatMoney(
  amount: number,
  currency: string,
  mode: CurrencyDisplayMode = loadCurrencyDisplayMode(),
): string {
  return formatAmountWithCurrency(roundMoney(amount), currency, mode)
}

/** @deprecated 与 formatMoney 同义，保留旧名以免调用点大改 */
export function formatAmountCode(
  amount: number,
  currency: string,
  mode: CurrencyDisplayMode = loadCurrencyDisplayMode(),
): string {
  return formatMoney(amount, currency, mode)
}

export function joinCurrencyAmounts(
  map: Record<string, number>,
  formatter: (amount: number, currency: string) => string = formatMoney,
): string {
  const parts = orderedCurrencyEntries(map).map(([currency, amount]) =>
    formatter(amount, currency),
  )
  return parts.join(' · ') || formatMoney(0, 'CNY')
}

export function payerPrimaryAndNotes(byCurrency: Record<string, number>): {
  primary: string
  notes: string[]
} {
  const entries = orderedCurrencyEntries(byCurrency)
  if (entries.length === 0) return { primary: formatMoney(0, 'CNY'), notes: [] }
  const cny = entries.find(([c]) => c === 'CNY' || c === '¥')
  const primaryEntry = cny ?? entries[0]
  const primary = formatMoney(primaryEntry[1], primaryEntry[0])
  const notes = entries
    .filter(([c]) => c !== primaryEntry[0])
    .map(([c, a]) => `包含 ${formatMoney(a, c)}`)
  return { primary, notes }
}

/** 净收支主币种文案：应收 / 应付 */
export function formatNetBalance(netByCurrency: Record<string, number>): {
  kind: 'receive' | 'pay' | 'even'
  text: string
} {
  const entries = orderedCurrencyEntries(netByCurrency).filter(
    ([, amount]) => Math.abs(amount) >= 0.01,
  )
  if (entries.length === 0) {
    return { kind: 'even', text: '已持平' }
  }
  // 以主币种（CNY 优先）决定方向；多币种并列
  const primaryNet = entries[0][1]
  if (primaryNet > 0) {
    return {
      kind: 'receive',
      text: `应收 ${entries.map(([c, a]) => formatAmountCode(a, c)).join(' · ')}`,
    }
  }
  return {
    kind: 'pay',
    text: `应付 ${entries.map(([c, a]) => formatAmountCode(Math.abs(a), c)).join(' · ')}`,
  }
}

export function transferConclusion(transfer: SettlementTransfer): string {
  return `${transfer.fromName} 需要转给 ${transfer.toName} ${formatMoney(transfer.amount, transfer.currency)}`
}

/**
 * @description 复制文案：总支出 → 人均 → 已垫付 → 应收/应付 → 最简转账。
 */
export function buildSettlementCopyText(
  tripName: string,
  result: SettlementResult,
): string {
  const lines: string[] = [`【行程结算 - ${tripName}】`]

  lines.push(
    `总支出：${joinCurrencyAmounts(result.totalByCurrency, formatMoney)}（共${result.expenseCount}笔）`,
  )

  if (result.participantCount >= 2 && Object.keys(result.shareByCurrency).length > 0) {
    lines.push(
      `人均应承担：${joinCurrencyAmounts(result.shareByCurrency, formatMoney)}（${result.participantCount}人平摊）`,
    )
  }

  lines.push('---------------')
  lines.push('各人已垫付：')
  for (const payer of result.payers) {
    const { notes } = payerPrimaryAndNotes(payer.byCurrency)
    const hasCny = payer.byCurrency.CNY != null || payer.byCurrency['¥'] != null
    const main = hasCny
      ? formatMoney(payer.byCurrency.CNY ?? payer.byCurrency['¥'] ?? 0, 'CNY')
      : joinCurrencyAmounts(payer.byCurrency, formatMoney)
    lines.push(`${payer.name}：${main}`)
    for (const note of notes) lines.push(`  ${note}`)
  }

  if (result.balances.length > 0) {
    lines.push('---------------')
    lines.push('净收支：')
    for (const bal of result.balances) {
      const net = formatNetBalance(bal.netByCurrency)
      lines.push(`${bal.name}：${net.text}`)
    }
  }

  lines.push('---------------')
  if (result.transfers.length === 0) {
    lines.push(
      result.participantCount === 2
        ? '💡 最终结算方案：哈哈，你们俩扯平啦！'
        : '💡 最终结算方案：当前无需互相转账',
    )
  } else {
    lines.push('💡 最终结算方案（最简转账路径）：')
    for (const t of result.transfers) {
      lines.push(transferConclusion(t))
    }
  }
  return lines.join('\n')
}
