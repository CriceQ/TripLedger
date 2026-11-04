/**
 * @file 行程结算弹窗
 * @description
 * 展示各人垫付汇总与最小转账方案；「我」相关文案高亮第一人称，便于分享。
 * 复制失败时提示长按——部分 WebView 无 clipboard 权限。
 */
import { useMemo, useState } from 'react'
import type { Expense } from '@/types'
import {
  buildSettlementCopyText,
  computeSettlement,
  formatMoney,
  type SettlementTransfer,
} from '@/settlement'
import { pb } from '@/api/pocketbase'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'

type SettlementModalProps = {
  open: boolean
  tripName: string
  expenses: Expense[]
  onClose: () => void
}

/**
 * @description 把转账边说成口语：优先「给我 / 我给」
 */
function transferHighlight(transfer: SettlementTransfer): string {
  const amount = formatMoney(transfer.amount, transfer.currency)
  if (transfer.toName === '我') {
    return `${transfer.fromName} 需要给我 ${amount}`
  }
  if (transfer.fromName === '我') {
    return `我需要给 ${transfer.toName} ${amount}`
  }
  return `${transfer.fromName} 需要给 ${transfer.toName} ${amount}`
}

/**
 * @description 结算结果展示与复制
 * @param props.tripName 写入复制文本标题
 * @param props.expenses 当前行程账单（调用方已过滤）
 */
export default function SettlementModal({
  open,
  tripName,
  expenses,
  onClose,
}: SettlementModalProps) {
  const [copying, setCopying] = useState(false)
  const selfId = String(pb.authStore.record?.id ?? '')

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
      // Android WebView / 非安全上下文常无 clipboard API
      showToast('复制失败，请手动长按选择')
    } finally {
      setCopying(false)
    }
  }

  return (
    <CenterModal open={open} title="本次行程结算" onClose={onClose} showFooter={false}>
      <div className="space-y-5 px-5 pb-5 pt-2">
        {result.payers.length === 0 ? (
          <p className="py-6 text-center text-sm font-light text-[#9ca3af]">暂无账单可结算</p>
        ) : (
          <>
            <ul className="space-y-3">
              {result.payers.map((payer) => {
                const amounts = Object.entries(payer.byCurrency)
                  .map(([currency, amount]) => formatMoney(amount, currency))
                  .join(' · ')
                return (
                  <li
                    key={payer.userId || payer.name}
                    className="flex items-baseline justify-between gap-3 border-b border-[#d4d4cf]/40 pb-3 last:border-0 last:pb-0"
                  >
                    <span className="text-sm font-light text-[#787774]">{payer.name}</span>
                    <span className="text-base font-light text-[#4a5568]">{amounts || '—'}</span>
                  </li>
                )
              })}
            </ul>

            <div className="space-y-2 pt-1 text-center">
              {result.transfers.length === 0 ? (
                <p className="text-base font-light tracking-wide text-[#9ca3af]">
                  账已结清，无需转账
                </p>
              ) : (
                result.transfers.map((transfer, index) => (
                  <p
                    key={`${transfer.fromUserId}-${transfer.toUserId}-${transfer.currency}-${index}`}
                    className="text-lg font-light tracking-wide text-[#4a5568]"
                  >
                    {transferHighlight(transfer)}
                  </p>
                ))
              )}
            </div>
          </>
        )}

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={copying || result.payers.length === 0}
            className="w-full rounded-xl bg-gradient-to-r from-[#4a5568] to-[#3b4252] py-2.5 text-center text-sm font-light text-white transition-opacity active:opacity-80 disabled:opacity-40"
            onClick={() => void handleCopy()}
          >
            复制结算文本
          </button>
          <button
            type="button"
            className="w-full py-2 text-center text-sm font-light text-[#787774]"
            onClick={onClose}
          >
            关闭
          </button>
        </div>
      </div>
    </CenterModal>
  )
}
