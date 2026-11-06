/**
 * @file 原生导出落盘 / 分享选择器
 * @description 命令式 API（同 Toast）：任意模块 await chooseNativeExportAction()。
 */
import { useEffect, useRef, useState } from 'react'
import ActionSheet from '@/components/ui/ActionSheet'
import { FileDownIcon, ShareIcon } from '@/components/layout/icons'

export type NativeExportChoice = 'save' | 'share'

type Request = {
  title: string
  resolve: (choice: NativeExportChoice | null) => void
}

type Listener = (req: Request | null) => void

const listeners = new Set<Listener>()
let pending: Request | null = null

function publish(req: Request | null) {
  listeners.forEach((listener) => listener(req))
}

/**
 * @description 弹出「保存到本地 / 分享给好友」；取消或点遮罩返回 null。
 */
export function chooseNativeExportAction(options?: {
  title?: string
}): Promise<NativeExportChoice | null> {
  const title = options?.title?.trim() || '导出文件'
  return new Promise((resolve) => {
    if (pending) {
      pending.resolve(null)
      pending = null
    }
    pending = {
      title,
      resolve: (choice) => {
        pending = null
        publish(null)
        resolve(choice)
      },
    }
    publish(pending)
  })
}

/** @description 挂在 App 根部，订阅命令式导出选择请求。 */
export function NativeExportHost() {
  const [req, setReq] = useState<Request | null>(null)
  const settledRef = useRef(false)

  useEffect(() => {
    const listener: Listener = (next) => {
      settledRef.current = false
      setReq(next)
    }
    listeners.add(listener)
    if (pending) setReq(pending)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  function settle(choice: NativeExportChoice | null) {
    if (!req || settledRef.current) return
    settledRef.current = true
    req.resolve(choice)
  }

  return (
    <ActionSheet
      open={!!req}
      title={req?.title}
      onClose={() => settle(null)}
      actions={[
        {
          label: '保存到本地',
          icon: <FileDownIcon className="h-[18px] w-[18px]" />,
          onClick: () => settle('save'),
        },
        {
          label: '分享给好友',
          icon: <ShareIcon className="h-[18px] w-[18px]" />,
          onClick: () => settle('share'),
        },
      ]}
    />
  )
}
