/**
 * @file 二级表单页交互闸
 * @description 挂载后短时锁定指针，吞掉来自上一页的幽灵点击；原样迁自 MainShell。
 */
import { useEffect, useState, type ReactNode } from 'react'

type Props = {
  lockKey: string
  children: ReactNode
}

/** @description lockKey 变化时 300ms 内 pointer-events-none */
export default function FormPageInteractionGate({ lockKey, children }: Props) {
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    setIsReady(false)
    const timer = window.setTimeout(() => setIsReady(true), 300)
    return () => window.clearTimeout(timer)
  }, [lockKey])

  return (
    <div
      className={isReady ? undefined : 'pointer-events-none'}
      aria-busy={!isReady}
    >
      {children}
    </div>
  )
}
