/**
 * @file 原生二维码全屏扫码层
 * @description
 * 仅在 Capacitor 原生壳使用 zxing 插件；Web 不走此组件。
 * 扫码期间把 html/body 背景设透明并 hideBackground，否则相机预览会被 SPA 白底挡住。
 * settledRef 保证成功/取消/卸载只收尾一次，避免 stopScan 与回调竞态双触发。
 */
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  BarcodeScanner,
  SupportedFormat,
} from 'capacitor-plugin-qr-barcode-scanner'
import { registerScanOverlayCancel } from '../hooks/scanOverlayGate'

type ScannerOverlayProps = {
  /** 识别到非空内容时回调原始字符串（由调用方 parse） */
  onSuccess: (raw: string) => void
  onCancel: () => void
}

/** 恢复 SPA 背景：去掉扫码专用 class 与临时 transparent */
function restorePageBackground() {
  document.documentElement.classList.remove('barcode-scanner-active')
  document.documentElement.style.removeProperty('background-color')
  document.body.style.removeProperty('background-color')
}

/**
 * @description 全屏扫码 Overlay（激光线 + 取消）；业务解析在 onSuccess 外完成
 * @param props.onSuccess 扫到内容
 * @param props.onCancel 用户取消 / 无权限 / 无内容 / 启动失败
 */
export default function ScannerOverlay({ onSuccess, onCancel }: ScannerOverlayProps) {
  const settledRef = useRef(false)
  // 用 ref 持有最新回调，避免 effect 依赖 onSuccess 导致反复启停相机
  const onSuccessRef = useRef(onSuccess)
  const onCancelRef = useRef(onCancel)
  const requestStopRef = useRef<(() => void) | null>(null)
  onSuccessRef.current = onSuccess
  onCancelRef.current = onCancel

  useEffect(() => {
    settledRef.current = false
    let backHandle: { remove: () => Promise<void> } | undefined
    let cancelled = false

    const stopNative = async (resolveScan: boolean) => {
      try {
        // resolveScan=true：取消等待中的 startScan Promise；false：已拿到结果后只停相机
        await BarcodeScanner.stopScan({ resolveScan })
      } catch {
        // 插件未启动或已停：忽略
      }
      try {
        await BarcodeScanner.showBackground()
      } catch {
        // 同上
      }
      restorePageBackground()
    }

    const settle = (fn: () => void, resolveScan: boolean) => {
      if (settledRef.current) return
      settledRef.current = true
      registerScanOverlayCancel(null)
      requestStopRef.current = null
      void backHandle?.remove()
      // 先停相机再回调 UI，避免透明底闪回白屏前仍显示激光层
      void stopNative(resolveScan).finally(fn)
    }

    const finishCancel = () => settle(() => onCancelRef.current(), true)
    const finishOk = (raw: string) =>
      settle(() => onSuccessRef.current(raw), false)

    requestStopRef.current = finishCancel
    // 供系统返回键 / 外层闸门统一取消扫码
    registerScanOverlayCancel(finishCancel)

    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('backButton', finishCancel).then((handle) => {
        if (cancelled || settledRef.current) {
          void handle.remove()
          return
        }
        backHandle = handle
      })
    }

    void (async () => {
      try {
        const status = await BarcodeScanner.checkPermission({ force: true })
        if (cancelled || settledRef.current) return
        if (!status.granted) {
          // 无权限：当作取消，由上层提示或保持配置页
          settle(() => onCancelRef.current(), false)
          return
        }

        document.documentElement.classList.add('barcode-scanner-active')
        document.documentElement.style.backgroundColor = 'transparent'
        document.body.style.backgroundColor = 'transparent'

        await BarcodeScanner.hideBackground()
        if (cancelled || settledRef.current) return

        const result = await BarcodeScanner.startScan({
          // 服务器配置码只用 QR，缩小解码范围提速
          targetedFormats: [SupportedFormat.QR_CODE],
        })

        if (cancelled || settledRef.current) return

        if (result.hasContent && result.content?.trim()) {
          finishOk(result.content.trim())
          return
        }
        // 用户关相机或空结果
        finishCancel()
      } catch (error) {
        if (cancelled || settledRef.current) return
        console.warn('[scanner] native start failed', error)
        settle(() => onCancelRef.current(), false)
      }
    })()

    return () => {
      cancelled = true
      registerScanOverlayCancel(null)
      requestStopRef.current = null
      void backHandle?.remove()
      if (!settledRef.current) {
        settledRef.current = true
        void stopNative(false)
      } else {
        restorePageBackground()
      }
    }
  }, [])

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[9999] bg-transparent">
      {/* 全屏激光带：top 12% / bottom 22% 避开状态栏与底按钮 */}
      <div className="scanner-laser-track absolute inset-x-0 top-[12%] bottom-[22%]">
        <div className="scanner-laser-shuttle h-full w-full">
          <div className="scanner-laser h-[2px] w-full" />
        </div>
      </div>

      {/* 112px：底按钮上方留白，避免文案与「取消」重叠 */}
      <p className="absolute bottom-[calc(112px+env(safe-area-inset-bottom,0px))] left-0 right-0 text-center text-[13px] font-light tracking-wide text-white/80">
        对准服务器二维码
      </p>

      <button
        type="button"
        className="pointer-events-auto absolute bottom-[calc(36px+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 rounded-full bg-white/15 px-9 py-3 text-[14px] font-light tracking-wide text-white/95"
        onClick={() => requestStopRef.current?.()}
      >
        取消
      </button>
    </div>,
    document.body,
  )
}
