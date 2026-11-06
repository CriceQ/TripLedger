/**
 * @file 首次登录新手引导（全屏轮播）
 * @description 无第三方库；状态切页 + 轻量滑动；完成写入 has_seen_onboarding。
 */
import { useCallback, useRef, useState } from 'react'
import { ONBOARDING_SLIDES } from '@/components/business/onboarding/onboardingContent'
import { markOnboardingSeen } from '@/lib/onboardingStorage'

type OnboardingProps = {
  onComplete: () => void
}

const SWIPE_MIN = 48

/**
 * @description 三页极简引导；跳过或「开始记账」写入本地后回调（淡出由 App 门闸负责）。
 */
export default function Onboarding({ onComplete }: OnboardingProps) {
  const [index, setIndex] = useState(0)
  const [slideKey, setSlideKey] = useState(0)
  const touchX = useRef<number | null>(null)
  const last = index >= ONBOARDING_SLIDES.length - 1
  const slide = ONBOARDING_SLIDES[index]

  const finish = useCallback(() => {
    markOnboardingSeen()
    onComplete()
  }, [onComplete])

  function go(next: number) {
    const clamped = Math.max(0, Math.min(ONBOARDING_SLIDES.length - 1, next))
    if (clamped === index) return
    setIndex(clamped)
    setSlideKey((k) => k + 1)
  }

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col bg-[#fafaf8]"
      style={{
        backgroundImage:
          'radial-gradient(rgba(74,85,104,0.04) 0.6px, transparent 0.6px)',
        backgroundSize: '14px 14px',
        paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
      }}
      onTouchStart={(event) => {
        touchX.current = event.changedTouches[0]?.clientX ?? null
      }}
      onTouchEnd={(event) => {
        const start = touchX.current
        touchX.current = null
        if (start == null) return
        const end = event.changedTouches[0]?.clientX ?? start
        const dx = end - start
        if (Math.abs(dx) < SWIPE_MIN) return
        if (dx < 0) {
          if (last) return
          go(index + 1)
        } else {
          go(index - 1)
        }
      }}
    >
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-8">
        <div
          key={slideKey}
          className="flex flex-1 flex-col items-center justify-center soft-enter"
        >
          <div className="mb-10 flex h-40 items-center justify-center opacity-90">
            {slide.art}
          </div>
          <h2 className="text-center text-xl font-light tracking-wide text-[#1e293b]">
            {slide.title}
          </h2>
          <p className="mt-4 max-w-sm text-center text-sm font-light leading-relaxed text-[#94a3b8]">
            {slide.body}
          </p>
        </div>

        <div className="flex items-center justify-center gap-2 pb-6">
          {ONBOARDING_SLIDES.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === index ? 'w-5 bg-[#4a5568]' : 'w-1.5 bg-[#d4d4cf]'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-4 pb-2">
          <button
            type="button"
            className="min-h-11 px-2 text-sm font-light text-[#94a3b8] transition-opacity active:opacity-70"
            onClick={finish}
          >
            跳过
          </button>
          {last ? (
            <button
              type="button"
              className="min-h-11 rounded-xl bg-gradient-to-r from-[#4a5568] to-[#3b4252] px-6 text-sm font-light text-white transition-[transform,opacity] active:scale-[0.98] active:opacity-80"
              onClick={finish}
            >
              开始记账
            </button>
          ) : (
            <button
              type="button"
              className="min-h-11 px-2 text-sm font-medium text-[#4a5568] transition-opacity active:opacity-70"
              onClick={() => go(index + 1)}
            >
              下一步
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
