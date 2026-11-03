import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { CapacitorUpdater } from '@capgo/capacitor-updater'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (Capacitor.isNativePlatform()) {
  // Transparent status bar over WebView — page bg paints into notch; --sat pads content.
  void StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {})
  void StatusBar.setBackgroundColor({ color: '#00000000' }).catch(() => {})
  void StatusBar.setStyle({ style: Style.Light }).catch(() => {})

  // Xiaomi / Capgo: native --sat inject can race; seed density-based fallback (status bar only).
  const seedSat = () => {
    const root = document.documentElement
    const current = root.style.getPropertyValue('--sat').trim()
    if (!current || current === '0px') {
      // ~134px status bar / dpr ≈ CSS px; do not inflate beyond real inset
      const cssPx = Math.max(24, Math.round(134 / (window.devicePixelRatio || 3)))
      root.style.setProperty('--sat', `${cssPx}px`)
    }
  }
  seedSat()
  window.addEventListener('resize', seedSat)
  document.addEventListener('visibilitychange', seedSat)

  void CapacitorUpdater.notifyAppReady().catch(() => {
    // Capgo rollback timer — best-effort notify
  })
}

const SPLASH_MIN_MS = 800

function dismissSplash() {
  const splash = document.getElementById('splash-screen')
  if (!splash) return

  window.setTimeout(() => {
    let removed = false
    const remove = () => {
      if (removed) return
      removed = true
      splash.removeEventListener('transitionend', remove)
      splash.remove()
    }

    splash.classList.add('fade-out')
    splash.addEventListener('transitionend', remove)
    // 兜底：部分环境可能不触发 transitionend
    window.setTimeout(remove, 600)
  }, SPLASH_MIN_MS)
}

dismissSplash()
