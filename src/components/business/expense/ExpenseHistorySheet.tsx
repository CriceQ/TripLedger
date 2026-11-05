/**
 * @file 账单修改记录底部抽屉
 * @description
 * 编辑页 History 入口。update 日志按 Diff 列表展示（旧值删除线 → 新值），
 * 超过 3 项默认折叠；details 始终为 JSON 对象，不拼接长句。
 */
import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import {
  fetchExpenseLogs,
  formatExpenseLogTime,
  listExpenseLogChanges,
  type ExpenseLog,
  type ExpenseLogChangeRow,
} from '@/api/expenseLogs'
import { registerModalDismiss } from '@/hooks/modalDismissGate'

type ExpenseHistorySheetProps = {
  open: boolean
  expenseId: string
  onClose: () => void
}

const PREVIEW_LIMIT = 3

function DiffValue({
  text,
  empty,
  struck,
}: {
  text: string
  empty: boolean
  struck?: boolean
}) {
  if (empty) {
    return (
      <span
        className={`text-sm italic text-[#cbd5e1] ${struck ? 'line-through' : ''}`}
      >
        空
      </span>
    )
  }
  if (struck) {
    return (
      <span className="break-all text-sm text-[#cbd5e1] line-through">{text}</span>
    )
  }
  return (
    <span className="break-all text-sm font-medium text-[#1e293b]">{text}</span>
  )
}

function ChangeDiffList({ rows }: { rows: ExpenseLogChangeRow[] }) {
  const [expanded, setExpanded] = useState(false)
  const overflow = rows.length > PREVIEW_LIMIT
  const visible = expanded || !overflow ? rows : rows.slice(0, PREVIEW_LIMIT)

  return (
    <div>
      <ul>
        {visible.map((row) => (
          <li
            key={row.key}
            className="flex items-start gap-3 border-b border-gray-100/50 py-2 last:border-b-0"
          >
            <span className="w-12 shrink-0 text-sm text-[#64748b]">{row.label}</span>
            <div className="min-w-0 flex-1 text-sm leading-snug">
              <DiffValue text={row.fromText} empty={row.fromEmpty} struck />
              <span className="mx-1 text-[#cbd5e1]" aria-hidden="true">
                →
              </span>
              <DiffValue text={row.toText} empty={row.toEmpty} />
            </div>
          </li>
        ))}
      </ul>
      {overflow ? (
        <button
          type="button"
          className="mt-1 w-full px-2 py-2 text-center text-xs font-light text-[#64b5f6] active:opacity-70"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? '收起' : `展开查看全部（${rows.length}）`}
        </button>
      ) : null}
    </div>
  )
}

function LogEntry({ log }: { log: ExpenseLog }) {
  const who = log.userName || '成员'
  const changes =
    log.action === 'update' ? listExpenseLogChanges(log.details) : []

  return (
    <li className="border-b border-gray-100 py-3 last:border-b-0">
      <p className="text-xs font-light tracking-wide text-[#94a3b8]">
        {formatExpenseLogTime(log.created)}
      </p>
      <p className="mt-1 text-sm font-medium text-[#1e293b]">
        {log.action === 'create' ? `${who} 创建了这笔账单` : `${who} 修改了账单`}
      </p>
      {changes.length > 0 ? (
        <div className="mt-2">
          <ChangeDiffList rows={changes} />
        </div>
      ) : null}
    </li>
  )
}

/**
 * @description 底部抽屉列出 expense_logs；打开时拉取，关闭时清空。
 */
export default function ExpenseHistorySheet({
  open,
  expenseId,
  onClose,
}: ExpenseHistorySheetProps) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  const [loading, setLoading] = useState(false)
  const [logs, setLogs] = useState<ExpenseLog[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setMounted(true)
      const frame = window.requestAnimationFrame(() => setShown(true))
      return () => window.cancelAnimationFrame(frame)
    }
    setShown(false)
    const timer = window.setTimeout(() => {
      setMounted(false)
      setLogs([])
      setError('')
      setLoading(false)
    }, 280)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open || !expenseId.trim()) return
    let cancelled = false
    setLoading(true)
    setError('')
    void fetchExpenseLogs(expenseId)
      .then((rows) => {
        if (!cancelled) setLogs(rows)
      })
      .catch((err) => {
        if (cancelled) return
        const text = err instanceof Error ? err.message : String(err ?? '加载失败')
        setError(text)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, expenseId])

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  useEffect(() => {
    if (!open) return
    return registerModalDismiss(onClose)
  }, [open, onClose])

  if (!mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label="关闭"
        className={`absolute inset-0 bg-[#4a5568]/30 transition-opacity duration-300 ease-out ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="账单修改记录"
        className={`relative z-10 flex max-h-[70vh] w-full max-w-lg flex-col rounded-t-2xl border border-[#d4d4cf]/80 bg-[#fafaf8] transition-transform duration-300 ease-out ${
          shown ? 'translate-y-0' : 'translate-y-full'
        }`}
        style={{ paddingBottom: 'max(1rem, var(--sab, 0px))' }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-center px-5 pb-2 pt-3">
          <span className="h-1 w-10 rounded-full bg-[#d4d4cf]" aria-hidden="true" />
        </div>
        <h2 className="shrink-0 px-5 pb-2 text-center text-sm font-light text-[#4a5568]">
          账单修改记录
        </h2>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          {loading ? (
            <p key="hist-loading" className="soft-enter py-8 text-center text-xs font-light text-[#9ca3af]">
              加载中…
            </p>
          ) : error ? (
            <p key="hist-error" className="soft-enter py-8 text-center text-xs font-light text-[#c4a484]">
              加载失败：{error}
            </p>
          ) : logs.length === 0 ? (
            <p key="hist-empty" className="soft-enter py-8 text-center text-xs font-light text-[#9ca3af]">
              暂无修改记录
            </p>
          ) : (
            <ul key="hist-list" className="soft-enter">
              {logs.map((log) => (
                <LogEntry key={log.id} log={log} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** 顶栏极小线描时钟/历史图标 */
export function HistoryIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="8.25" />
      <path d="M12 7.75V12l2.75 1.75" />
      <path d="M8.5 4.75 7 3.25" />
      <path d="M5.75 7.25 4.25 6.5" />
    </svg>
  )
}

/**
 * @description 编辑页右上角历史入口：点击打开修改记录抽屉。
 */
export function ExpenseHistoryHeaderButton({ expenseId }: { expenseId: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label="账单修改记录"
        className="flex h-11 w-11 shrink-0 items-center justify-center text-[#9ca3af] active:opacity-60"
        onClick={() => setOpen(true)}
      >
        <HistoryIcon className="h-[1.125rem] w-[1.125rem]" />
      </button>
      <ExpenseHistorySheet
        open={open}
        expenseId={expenseId}
        onClose={() => setOpen(false)}
      />
    </>
  )
}
