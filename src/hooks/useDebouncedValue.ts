/**
 * @file 通用防抖值：输入即时、下游延迟更新
 */
import { useEffect, useState } from 'react'

/**
 * @description 在 delay 毫秒内值不再变化后，才更新返回值
 */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])

  return debounced
}
