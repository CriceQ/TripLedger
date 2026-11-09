/**
 * @file main.tsx — 应用入口
 * @description
 * 移动端浏览器先出下载落地页；原生 / PC 直接进 App。
 * 把 App 挂到 #root。原生壳里状态栏透明覆盖，并用 --sat 下移内容；
 * 启动闪屏至少停留一小段时间再淡出。
 */
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@/index.css'
import App from '@/App'
import MobileWebLanding from '@/components/layout/MobileWebLanding'
import {
  forceMobileWebSession,
  shouldShowMobileWebLanding,
} from '@/lib/runtimeEnv'

/**
 * @description 环境分发：移动浏览器 → 落地页；否则渲染正式 App。
 * 不挂载 App 时不做版本门闸 / 登录请求，避免干扰引导页。
 */
function Root() {
  const [showLanding, setShowLanding] = useState(() =>
    shouldShowMobileWebLanding(),
  )

  if (showLanding) {
    return (
      <MobileWebLanding
        onContinueWeb={() => {
          forceMobileWebSession()
          setShowLanding(false)
        }}
      />
    )
  }

  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)

if (Capacitor.isNativePlatform()) {
  // 状态栏透明并叠在 WebView 上，页面背景才能铺进刘海；内容区靠 CSS 变量 --sat 下移，避免被状态栏挡住。
  void StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {})
  // #00000000 是全透明。只改样式仍可能留下一条实色，所以背景色也要清掉。插件失败不能挡住启动。
  void StatusBar.setBackgroundColor({ color: '#00000000' }).catch(() => {})
  void StatusBar.setStyle({ style: Style.Light }).catch(() => {})

  // 原生注入 --sat 可能和首屏抢跑。这里只按屏幕密度估一个状态栏高度作兜底，不估底部安全区。
  const seedSat = () => {
    const root = document.documentElement
    const current = root.style.getPropertyValue('--sat').trim()
    // 已经有非 0 的注入值就别覆盖，避免把系统给的真实 inset 改掉。
    if (!current || current === '0px') {
      // 常见状态栏大约 134 物理像素，除以 dpr 得到 CSS 像素。下限 24，避免密度异常时贴顶；dpr 缺失时按 3 估算。不要把估值撑得超过真实 inset。
      const cssPx = Math.max(24, Math.round(134 / (window.devicePixelRatio || 3)))
      root.style.setProperty('--sat', `${cssPx}px`)
    }
  }
  seedSat()
  // 旋转、分屏或从后台回来时密度和 inset 可能变，需要重估。
  window.addEventListener('resize', seedSat)
  document.addEventListener('visibilitychange', seedSat)
}

/** 闪屏最少停留 800ms。资源很快就绪时也不会一闪而过。 */
const SPLASH_MIN_MS = 800

function dismissSplash() {
  const splash = document.getElementById('splash-screen')
  // 页面没有闪屏节点（例如热更新后已移除）时直接返回，避免空引用。
  if (!splash) return

  window.setTimeout(() => {
    let removed = false
    const remove = () => {
      // transitionend 和下面的超时都可能调用 remove，用标记保证只摘一次。
      if (removed) return
      removed = true
      splash.removeEventListener('transitionend', remove)
      splash.remove()
    }

    splash.classList.add('fade-out')
    splash.addEventListener('transitionend', remove)
    // 兜底：部分环境可能不触发 transitionend。淡出动画是 0.5s，600ms 略长一点，超时仍强制移除，避免闪屏永远盖住页面。
    window.setTimeout(remove, 600)
  }, SPLASH_MIN_MS)
}

dismissSplash()
