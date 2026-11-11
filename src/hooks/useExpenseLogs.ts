/**
 * @file 账单修改记录拉取
 * @description ExpenseHistorySheet 只用本 hook 的 loading/logs/error，不直接调 API。
 */
import { useEffect, useState } from 'react'
import { fetchExpenseLogs, type ExpenseLog } from '@/api/expenseLogs'

/**
 * @description 抽屉打开时拉日志；关闭卸载后清空，避免下次闪旧数据
 */
export function useExpenseLogs(open: boolean, expenseId: string, mounted: boolean) {
  const [loading, setLoading] = useState(false)
  const [logs, setLogs] = useState<ExpenseLog[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    if (open || mounted) return
    setLogs([])
    setError('')
    setLoading(false)
  }, [open, mounted])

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

  return { loading, logs, error }
}
