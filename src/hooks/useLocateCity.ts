/**
 * @file 短超时定位城市 Hook
 * @description 封装 getCurrentCity，暴露 locating 状态供图标 Loading。
 */
import { useCallback, useRef, useState } from 'react'
import { getCurrentCity } from '@/utils/locateCity'

/**
 * @description 一键定位当前城市；并发调用会直接返回空串。
 */
export function useLocateCity() {
  const [locating, setLocating] = useState(false)
  const busyRef = useRef(false)

  const locateCity = useCallback(async (): Promise<string> => {
    if (busyRef.current) return ''
    busyRef.current = true
    setLocating(true)
    try {
      return await getCurrentCity()
    } finally {
      busyRef.current = false
      setLocating(false)
    }
  }, [])

  return { locating, locateCity }
}
