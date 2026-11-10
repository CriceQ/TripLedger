/**
 * @file 汇总卡长按截图 / 分享预览
 * @description 只搬迁原 Summary 内长按与 SharePreview 逻辑，不改交互阈值。
 */
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react'
import SharePreviewModal from '@/components/business/shared/SharePreviewModal'
import { showToast } from '@/components/ui/Toast'
import {
  captureSummaryCardElement,
  lightHaptic,
  shareSummaryImageDataUrl,
} from '@/lib/shareSummaryCard'

const LONG_PRESS_MS = 600
const MOVE_CANCEL_PX = 12

/**
 * @description 长按生成海报 + 预览弹窗状态；供 Summary 外壳挂载到 section。
 */
export function useSummaryExport() {
  const [pressing, setPressing] = useState(false)
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [sharingOut, setSharingOut] = useState(false)
  const summaryRef = useRef<HTMLElement>(null)
  const longPressTimer = useRef<number | null>(null)
  const pressOrigin = useRef<{ x: number; y: number } | null>(null)
  const capturingRef = useRef(false)

  useEffect(() => {
    return () => {
      if (longPressTimer.current != null) window.clearTimeout(longPressTimer.current)
    }
  }, [])

  function clearLongPress() {
    if (longPressTimer.current != null) {
      window.clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
    pressOrigin.current = null
    setPressing(false)
  }

  function closePreview() {
    setPreviewOpen(false)
    setPreviewImage(null)
    setSharingOut(false)
  }

  async function triggerCapturePreview() {
    clearLongPress()
    const node = summaryRef.current
    if (!node || capturingRef.current || previewOpen) return
    capturingRef.current = true
    showToast('正在生成海报...')
    try {
      const dataUrl = await captureSummaryCardElement(node)
      setPreviewImage(dataUrl)
      setPreviewOpen(true)
      lightHaptic()
    } catch (error) {
      const message = error instanceof Error ? error.message : '生成失败'
      showToast(message.startsWith('生成') ? message : `生成失败：${message}`)
    } finally {
      capturingRef.current = false
    }
  }

  async function confirmShare() {
    if (!previewImage || sharingOut) return
    setSharingOut(true)
    try {
      await shareSummaryImageDataUrl(previewImage)
      closePreview()
    } catch (error) {
      const message = error instanceof Error ? error.message : '分享失败'
      if (!/abort|cancel|取消/i.test(message)) {
        showToast(message.startsWith('分享') ? message : `分享失败：${message}`)
      }
      closePreview()
    }
  }

  function beginLongPress(clientX: number, clientY: number, target: EventTarget | null) {
    // 按钮 / 构成图交互区不触发长按，避免吃掉色块与进度条点击
    const node = target as HTMLElement | null
    if (
      node?.closest?.(
        'button, a, input, textarea, [data-summary-interactive]',
      )
    ) {
      return
    }
    clearLongPress()
    pressOrigin.current = { x: clientX, y: clientY }
    setPressing(true)
    longPressTimer.current = window.setTimeout(() => {
      longPressTimer.current = null
      void triggerCapturePreview()
    }, LONG_PRESS_MS)
  }

  function moveLongPress(clientX: number, clientY: number) {
    const origin = pressOrigin.current
    if (!origin) return
    if (
      Math.hypot(clientX - origin.x, clientY - origin.y) > MOVE_CANCEL_PX
    ) {
      clearLongPress()
    }
  }

  const sectionProps = {
    onContextMenu: (event: ReactMouseEvent) => event.preventDefault(),
    onTouchStart: (event: ReactTouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      beginLongPress(touch.clientX, touch.clientY, event.target)
    },
    onTouchMove: (event: ReactTouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      moveLongPress(touch.clientX, touch.clientY)
    },
    onTouchEnd: clearLongPress,
    onTouchCancel: clearLongPress,
    onMouseDown: (event: ReactMouseEvent) => {
      if (event.button !== 0) return
      beginLongPress(event.clientX, event.clientY, event.target)
    },
    onMouseMove: (event: ReactMouseEvent) => {
      if (event.buttons !== 1) return
      moveLongPress(event.clientX, event.clientY)
    },
    onMouseUp: clearLongPress,
    onMouseLeave: clearLongPress,
  }

  const previewModal = (
    <SharePreviewModal
      open={previewOpen}
      previewImage={previewImage}
      sharing={sharingOut}
      onClose={closePreview}
      onShare={() => {
        void confirmShare()
      }}
    />
  )

  return {
    summaryRef,
    pressing,
    sectionProps,
    previewModal,
  }
}
