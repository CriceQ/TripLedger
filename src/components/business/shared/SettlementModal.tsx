/**
 * @file 行程结算弹窗
 * @description
 * 推导式展示：总支出 → 人均 → 已垫付 → 净收支（应收/应付）→ 最简转账。
 * 复制文案与弹窗口径一致；外币仅备注。
 */
import { useMemo, useState } from 'react'
import type { Expense } from '@/types'
import {
  buildSettlementCopyText,
  computeSettlement,
  formatMoney,
  formatNetBalance,
  joinCurrencyAmounts,
  payerPrimaryAndNotes,
  transferConclusion,
} from '@/utils/settlement'
import { pb } from '@/api/pocketbase'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'

type SettlementModalProps = {
  open: boolean
  tripName: string
  expenses: Expense[]
  onClose: () => void
}

/**
 * @description 结算结果展示与复制
 */
export default function SettlementModal({
  open,
  tripName,
  expenses,
  onClose,
}: SettlementModalProps) {
  const [copying, setCopying] = useState(false)
  const selfId = String(pb.authStore.record?.id ?? '')
  const currencyMode = useCurrencyDisplayMode()

  const result = useMemo(
    () => computeSettlement(expenses, selfId),
    [expenses, selfId],
  )

  async function handleCopy() {
    const text = buildSettlementCopyText(tripName, result)
    setCopying(true)
    try {
      await navigator.clipboard.writeText(text)
      showToast('结算文本已复制')
    } catch {
      showToast('复制失败，请手动长按选择')
    } finally {
      setCopying(false)
    }
  }

  const hasData = result.payers.length > 0
  const totalText = joinCurrencyAmounts(result.totalByCurrency, (amount, currency) =>
    formatMoney(amount, currency, currencyMode),
  )
  const shareText = joinCurrencyAmounts(result.shareByCurrency, (amount, currency) =>
    formatMoney(amount, currency, currencyMode),
  )

  return (
    <CenterModal open={open} title="本次行程结算" onClose={onClose} showFooter={false}>
      <div className="max-h-[min(70vh,32rem)] space-y-5 overflow-y-auto px-5 pb-5 pt-2">
        {!hasData ? (
          <p className="soft-enter py-6 text-center text-sm font-light text-[#9ca3af]">
            暂无账单可结算
          </p>
        ) : (
          <div className="soft-enter space-y-5">
            {/* 总支出 / 人均 */}
            <div className="space-y-2 text-sm font-light text-[#4a5568]">
              <p>
                总支出：
                <span className="font-medium tabular-nums text-[#1e293b]">{totalText}</span>
              </p>
              {result.participantCount >= 2 && Object.keys(result.shareByCurrency).length > 0 ? (
                <p>
                  人均应承担：
                  <span className="font-medium tabular-nums text-[#1e293b]">{shareText}</span>
                  <span className="text-[#94a3b8]">
                    （{result.participantCount}人平摊）
                  </span>
                </p>
              ) : null}
            </div>

            {/* 各人已垫付 */}
            <div>
              <p className="mb-2 text-[11px] font-light tracking-wide text-[#94a3b8]">
                各人已垫付
              </p>
              <ul className="space-y-2.5">
                {result.payers.map((payer) => {
                  const { primary, notes } = payerPrimaryAndNotes(payer.byCurrency)
                  return (
                    <li key={payer.userId || payer.name}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-light text-[#64748b]">{payer.name}</span>
                        <span className="text-sm font-medium tabular-nums text-[#1e293b]">
                          {primary}
                        </span>
                      </div>
                      {notes.length > 0 ? (
                        <div className="mt-0.5 space-y-0.5 text-right">
                          {notes.map((note) => (
                            <p
                              key={note}
                              className="text-[10px] font-light tabular-nums text-[#94a3b8]"
                            >
                              {note}
                            </p>
                          ))}
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </div>

            {/* 净收支 */}
            {result.balances.length > 0 ? (
              <div>
                <p className="mb-2 text-[11px] font-light tracking-wide text-[#94a3b8]">
                  净收支（应收 / 应付）
                </p>
                <ul className="space-y-2">
                  {result.balances.map((bal) => {
                    const net = formatNetBalance(bal.netByCurrency)
                    const color =
                      net.kind === 'receive'
                        ? 'text-[#5a8f6a]'
                        : net.kind === 'pay'
                          ? 'text-[#c07878]'
                          : 'text-[#94a3b8]'
                    return (
                      <li
                        key={bal.userId}
                        className="flex items-baseline justify-between gap-3"
                      >
                        <span className="text-sm font-light text-[#64748b]">{bal.name}</span>
                        <span className={`text-sm font-medium tabular-nums ${color}`}>
                          {net.text}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : null}

            {/* 最简转账 */}
            <div className="rounded-xl bg-[#f1f5f9]/90 px-4 py-3.5">
              {result.transfers.length === 0 ? (
                <p className="text-center text-base font-medium leading-relaxed text-[#4a5568]">
                  {result.participantCount === 2
                    ? '哈哈，你们俩扯平啦！'
                    : '账已结清，无需转账'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-center text-[11px] font-light tracking-wide text-[#94a3b8]">
                    最终结算方案（最简转账路径）
                  </p>
                  {result.transfers.map((transfer, index) => (
                    <p
                      key={`${transfer.fromUserId}-${transfer.toUserId}-${transfer.currency}-${index}`}
                      className="text-center text-base font-medium leading-snug tracking-wide text-[#1e293b]"
                    >
                      {transferConclusion(transfer)}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="pt-0.5">
          <button
            type="button"
            disabled={copying || !hasData}
            className="w-full rounded-xl bg-[#4a5568] py-2.5 text-center text-sm font-light text-white transition-opacity active:opacity-80 disabled:opacity-40"
            onClick={() => void handleCopy()}
          >
            复制结算文本
          </button>
        </div>
      </div>
    </CenterModal>
  )
}
