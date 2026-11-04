/**
 * @file 服务器连接页（connect.html 入口）
 * @description
 * 在浏览器展示本机/反代 PB 地址的二维码，供 App「扫码配置」读取。
 * 默认 URL：?url= 优先 → /pb 前缀同源 → location.origin。
 */
import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { normalizePocketBaseUrl } from '../api/pocketbase'

/**
 * @description 解析页面初始服务器地址（query 或根据挂载路径推断）
 * @returns 规范化 URL；query 非法时忽略并走同源推断
 */
function resolveInitialUrl(): string {
  try {
    const fromQuery = new URLSearchParams(window.location.search).get('url')?.trim()
    if (fromQuery) return normalizePocketBaseUrl(fromQuery)
  } catch {
    // search 异常时忽略，改用 location
  }
  const { protocol, host, pathname } = window.location
  const origin = `${protocol}//${host}`.replace(/\/+$/, '')
  // nginx 把 SPA 挂在 /pb/ 时，扫码也应指向 /pb API 根
  if (pathname === '/pb' || pathname.startsWith('/pb/')) {
    return `${origin}/pb`
  }
  return origin
}

/**
 * @description 生成可扫码绑定的服务器二维码页
 */
export default function ConnectPage() {
  const [urlInput, setUrlInput] = useState(() => resolveInitialUrl())
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [error, setError] = useState('')

  const normalized = useMemo(() => {
    try {
      return normalizePocketBaseUrl(urlInput)
    } catch {
      return ''
    }
  }, [urlInput])

  // normalized 变化时重绘 QR；cancelled 防止快速输入导致乱序写回旧图
  useEffect(() => {
    let cancelled = false
    async function renderQr() {
      if (!normalized) {
        setQrDataUrl('')
        setError('请输入合法的 http(s) 地址')
        return
      }
      try {
        const dataUrl = await QRCode.toDataURL(normalized, {
          // 240：与外框 h-60 留白匹配；margin 2 模块边距利于手机对焦
          width: 240,
          margin: 2,
          color: { dark: '#4a5568', light: '#ffffff' },
        })
        if (cancelled) return
        setQrDataUrl(dataUrl)
        setError('')
      } catch {
        if (cancelled) return
        setQrDataUrl('')
        setError('二维码生成失败')
      }
    }
    void renderQr()
    return () => {
      cancelled = true
    }
  }, [normalized])

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col items-center justify-center bg-[#f5f5f4] px-6 py-10 text-[#4a5568]">
      <h1 className="text-2xl font-extralight tracking-widest">拾旅</h1>
      <p className="mt-2 text-center text-sm font-light text-[#787774]">
        用手机 App 扫描下方二维码，即可绑定本服务器
      </p>

      <div className="mt-8 flex h-60 w-60 items-center justify-center rounded-2xl border border-[#d4d4cf]/70 bg-white shadow-sm">
        {qrDataUrl ? (
          <img src={qrDataUrl} alt="服务器地址二维码" className="h-52 w-52" />
        ) : (
          <span className="px-4 text-center text-xs font-light text-[#9ca3af]">
            {error || '生成中…'}
          </span>
        )}
      </div>

      <p className="mt-4 break-all text-center text-sm font-light text-[#4a5568]">
        {normalized || '—'}
      </p>

      <label className="mt-8 w-full space-y-1.5">
        <span className="text-xs font-light text-[#787774]">
          对外地址（反代 / 域名时可改）
        </span>
        <input
          className="w-full rounded-lg border border-[#d4d4cf]/80 bg-white px-3 py-2.5 text-sm font-light text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400/40"
          type="url"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="https://yourdomain.com"
          value={urlInput}
          onChange={(event) => setUrlInput(event.target.value)}
        />
      </label>

      <p className="mt-6 text-center text-[11px] font-light leading-relaxed text-[#9ca3af]">
        打开 App → 配置服务器 → 扫码配置。网页版本页可不配地址（同源）。
      </p>
      <a
        className="mt-3 text-[11px] font-light text-[#9ca3af] underline-offset-2 hover:underline"
        href="./"
      >
        进入网页版
      </a>
    </div>
  )
}
