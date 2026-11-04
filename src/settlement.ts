/**
 * @file settlement.ts — 行程 AA 结算
 * @description
 * 按币种汇总「记过账的人」各自实付，再在有用户 id 的成员之间均摊，
 * 生成笔数较少的转账建议，并拼出可复制的结算文案。
 */
import type { Expense } from '@/types'

/** 某个付款人在各币种下的实付合计 */
export type PayerTotal = {
  userId: string
  name: string
  isSelf: boolean
  byCurrency: Record<string, number>
}

/** 一笔建议转账：欠款人 → 垫付人，金额与币种 */
export type SettlementTransfer = {
  fromUserId: string
  fromName: string
  toUserId: string
  toName: string
  amount: number
  currency: string
}

/** 结算结果：付款人明细、建议转账、各币种总额 */
export type SettlementResult = {
  payers: PayerTotal[]
  transfers: SettlementTransfer[]
  totalByCurrency: Record<string, number>
}

function roundMoney(value: number): number {
  // 乘 100 再四舍五入，把金额收到「分」。用来消掉 0.1+0.2 这类二进制浮点尾巴。
  return Math.round(value * 100) / 100
}

function formatName(expense: Expense, selfId: string): { userId: string; name: string; isSelf: boolean } {
  const userId = expense.createdById?.trim() || ''
  // 没有记账人 id 时无法指向具体成员，汇总里单独标成「未标注」，且不参与转账。
  if (!userId) {
    return { userId: '', name: '未标注', isSelf: false }
  }
  if (userId === selfId) {
    return { userId, name: '我', isSelf: true }
  }
  // 有 id 但没有展开出的显示名时，用「成员」占位，避免结算文案出现空白称呼。
  const label = expense.createdByName?.trim() || '成员'
  return { userId, name: label, isSelf: false }
}

/**
 * @description 按币种做 AA：只在记过账的人之间均摊。先汇总各人实付，再对有用户 id 的成员计算应补差额，并用「大额优先」贪心合并成较少笔转账。
 * @param expenses 本行程账单。金额 ≤ 0 的行不计入。
 * @param selfId 当前用户 id。命中时显示名固定为「我」，并排在付款人列表最前。
 * @returns 付款人合计、建议转账、各币种总额。无人或只有一人可识别时 transfers 为空。
 */
export function computeSettlement(
  expenses: Expense[],
  selfId: string,
): SettlementResult {
  const payerMap = new Map<string, PayerTotal>()
  const totalByCurrency: Record<string, number> = {}

  for (const expense of expenses) {
    // 缺币种或纯空白都归到 CNY，避免空字符串单独成一桶把总额拆碎。
    const currency = (expense.currency || 'CNY').trim() || 'CNY'
    // 非数字变成 NaN 后会被 || 0 吃掉；≤ 0（含退款负数）不参与结算。
    const amount = Number(expense.amount) || 0
    if (amount <= 0) continue

    const meta = formatName(expense, selfId)
    // 空 userId 不能当 Map 键，否则会和「真实 id 恰好等于显示名」撞车；用前缀把未标注的人隔开。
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

  // 「我」排在最前，其余按中文名排序，复制出来的名单顺序稳定。
  const payers = [...payerMap.values()].sort((a, b) => {
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1
    return a.name.localeCompare(b.name, 'zh')
  })

  // 没有 userId 的「未标注」只出现在合计里，不生成转账：不知道该让谁付给谁。
  const known = payers.filter((p) => p.userId)
  const transfers: SettlementTransfer[] = []

  // 至少两名可识别成员才有 AA；一个人无需互相转账。
  if (known.length >= 2) {
    const currencies = [...new Set(known.flatMap((p) => Object.keys(p.byCurrency)))]
    for (const currency of currencies) {
      // 均摊人数是全部可识别成员，没付过该币种的人按 0 计入，从而变成欠款方。
      const n = known.length
      const paid = known.map((p) => ({
        userId: p.userId,
        name: p.name,
        amount: roundMoney(p.byCurrency[currency] || 0),
      }))
      const total = roundMoney(paid.reduce((sum, p) => sum + p.amount, 0))
      if (total <= 0) continue
      const share = roundMoney(total / n)
      // delta > 0 多付（应收），delta < 0 少付（应补）。不足 1 分视为已结清，丢掉舍入零头。
      const deltas = paid
        .map((p) => ({ ...p, delta: roundMoney(p.amount - share) }))
        .filter((p) => Math.abs(p.delta) >= 0.01)

      const creditors = deltas
        .filter((p) => p.delta > 0)
        .map((p) => ({ ...p }))
        .sort((a, b) => b.delta - a.delta)
      // 欠款取绝对值，后面用 Math.min 对两笔正数余额，比较才有意义。
      const debtors = deltas
        .filter((p) => p.delta < 0)
        .map((p) => ({ ...p, delta: -p.delta }))
        .sort((a, b) => b.delta - a.delta)

      // 大额优先配对：当前欠得最多的人先还给垫得最多的人，一侧结清就换下一个人，笔数少于两两互转。
      let i = 0
      let j = 0
      while (i < debtors.length && j < creditors.length) {
        const pay = Math.min(debtors[i].delta, creditors[j].delta)
        const amount = roundMoney(pay)
        // 不足 1 分不写进转账列表，避免出现 0 元建议。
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

/**
 * @description 把金额格式化成结算文案用的字符串。整数不带小数，其余保留两位；人民币显示 ¥ 前缀。
 * @param amount 原始金额，内部会先收到分。
 * @param currency 币种代码。`CNY` 或已经是 `¥` 时都渲染成人民币符号，其它币种贴在数字后面。
 * @returns 如 `¥12`、`¥12.50`、`3.00 USD`。
 */
export function formatMoney(amount: number, currency: string): string {
  const value = roundMoney(amount)
  // 10 与 10.00 在收到分之后都是整数，省略小数更干净；10.5 则固定两位，避免聊天里位数不齐。
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2)
  if (currency === 'CNY' || currency === '¥') return `¥${text}`
  return `${text} ${currency}`
}

/**
 * @description 把结算结果拼成可直接复制的纯文本：谁付了多少、合计、以及建议谁给谁转账。
 * @param tripName 行程名，放在标题里。
 * @param result computeSettlement 的返回值。
 * @returns 以换行拼接的文案。没有建议转账时写明「当前无需互相转账」。
 */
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
    // 极端情况下某人没有任何币种记录时，避免冒号后面空白。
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
      // 主语是「我」时换成第一人称，复制到聊天里可以直接发，不用再改称呼。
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
