/**
 * @file 移动端浏览器落地页
 * @description 引导下载 Android APK；可选继续体验受限网页版。
 */
import { useEffect, useState } from 'react'

const FALLBACK_APK =
  'https://gitee.com/PencilSilent/trip-ledger/releases/download/v1.8.2/TripLedger-1.8.2-android.apk'
const RELEASES_PAGE = 'https://gitee.com/PencilSilent/trip-ledger/releases'

type Props = {
  onContinueWeb: () => void
}

/** 同源 version.json 优先；失败回退 Gitee 直链 */
async function resolveApkUrl(): Promise<string> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return FALLBACK_APK
    const data = (await res.json()) as { apkUrl?: string }
    const url = String(data.apkUrl ?? '').trim()
    return url || FALLBACK_APK
  } catch {
    return FALLBACK_APK
  }
}

/** @description 全屏暖白引导：图标 + 下载按钮 + 网页版逃生口 */
export default function MobileWebLanding({ onContinueWeb }: Props) {
  const [apkUrl, setApkUrl] = useState(FALLBACK_APK)

  useEffect(() => {
    let alive = true
    void resolveApkUrl().then((url) => {
      if (alive) setApkUrl(url)
    })
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="fixed inset-0 z-[300] flex flex-col items-center justify-center bg-[#fafaf8] px-8">
      <img
        src="/icon.svg"
        alt="拾旅"
        className="h-24 w-24"
        width={96}
        height={96}
      />
      <h1 className="mt-6 text-2xl font-medium tracking-wide text-[#1e293b]">
        拾旅
      </h1>
      <p className="mt-4 max-w-xs text-center text-sm font-light leading-relaxed text-[#64748b]">
        拾旅专为手机原生打造，为了获得最佳的记账与震动体验，请下载 Android App。
      </p>
      <p className="mt-3 max-w-xs text-center text-xs font-light leading-relaxed text-[#94a3b8]">
        微信内无法直接下载 APK，请点击右上角选择「在浏览器中打开」再下载。
      </p>
      <a
        href={apkUrl}
        className="mt-8 flex min-h-12 w-full max-w-xs items-center justify-center rounded-xl bg-[#4a5568] text-sm font-light text-white transition-opacity active:opacity-70"
      >
        下载 Android APK
      </a>
      <a
        href={RELEASES_PAGE}
        className="mt-3 text-xs font-light text-[#94a3b8] underline-offset-2 transition-opacity active:opacity-70"
        target="_blank"
        rel="noreferrer"
      >
        打开 Gitee Releases
      </a>
      <button
        type="button"
        className="mt-10 text-[11px] font-light text-[#cbd5e1] transition-opacity active:opacity-70"
        onClick={onContinueWeb}
      >
        仍要体验网页版（功能受限）
      </button>
    </div>
  )
}
