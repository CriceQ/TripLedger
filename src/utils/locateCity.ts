/**
 * @file 短超时定位 + 逆地理城市名
 * @description
 * 权限弹窗不计入 3 秒预算（否则首次点定位针会「假失败」）。
 * 授权完成后再对取坐标 / 逆地理施加短超时；失败返回空串。
 */
import { Capacitor } from '@capacitor/core'
import { Geolocation } from '@capacitor/geolocation'

/** 取坐标 + 逆地理的合计预算（不含权限弹窗等待） */
const LOCATE_BUDGET_MS = 3000
/** 浏览器首次授权弹窗可能较慢，单独放宽 */
const BROWSER_PROMPT_BUDGET_MS = 15000

type LatLng = { latitude: number; longitude: number }

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('locate-timeout')), ms)
    promise.then(
      (value) => {
        window.clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        window.clearTimeout(timer)
        reject(error)
      },
    )
  })
}

/** 原生：先拿权限，不套短超时，避免用户点「允许」时已被判失败 */
async function ensureNativePermission(): Promise<void> {
  const permission = await Geolocation.checkPermissions()
  if (permission.location === 'granted' || permission.coarseLocation === 'granted') {
    return
  }
  const requested = await Geolocation.requestPermissions()
  if (requested.location !== 'granted' && requested.coarseLocation !== 'granted') {
    throw new Error('locate-denied')
  }
}

async function readNativeCoords(timeoutMs: number): Promise<LatLng> {
  const position = await Geolocation.getCurrentPosition({
    enableHighAccuracy: false,
    timeout: timeoutMs,
    maximumAge: 60_000,
  })
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  }
}

async function browserPermissionGranted(): Promise<boolean | null> {
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' })
    if (status.state === 'denied') throw new Error('locate-denied')
    if (status.state === 'granted') return true
    return false
  } catch (error) {
    if (error instanceof Error && error.message === 'locate-denied') throw error
    return null
  }
}

async function readBrowserCoords(timeoutMs: number): Promise<LatLng> {
  if (!navigator.geolocation) throw new Error('locate-unavailable')
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        })
      },
      () => reject(new Error('locate-denied')),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60_000 },
    )
  })
}

async function readPosition(): Promise<LatLng> {
  if (Capacitor.isNativePlatform()) {
    await ensureNativePermission()
    return withTimeout(readNativeCoords(LOCATE_BUDGET_MS), LOCATE_BUDGET_MS)
  }
  const granted = await browserPermissionGranted()
  const budget = granted === true ? LOCATE_BUDGET_MS : BROWSER_PROMPT_BUDGET_MS
  return withTimeout(readBrowserCoords(budget), budget)
}

function bareCityLabel(raw: string): string {
  return raw
    .trim()
    .replace(/(特别行政区|自治州|地区|盟|市|区|县)$/, '')
    .trim()
}

async function reverseGeocodeCity(
  latitude: number,
  longitude: number,
  timeoutMs: number,
): Promise<string> {
  const url =
    `https://api.bigdatacloud.net/data/reverse-geocode-client` +
    `?latitude=${encodeURIComponent(String(latitude))}` +
    `&longitude=${encodeURIComponent(String(longitude))}` +
    `&localityLanguage=zh`
  const res = await withTimeout(fetch(url), timeoutMs)
  if (!res.ok) return ''
  const data = (await res.json()) as {
    city?: string
    locality?: string
    principalSubdivision?: string
  }
  const candidates = [data.city, data.locality, data.principalSubdivision]
  for (const candidate of candidates) {
    const label = bareCityLabel(String(candidate ?? ''))
    if (label) return label
  }
  return ''
}

/**
 * @description 拿到当前城市名；权限弹窗等待不计入短超时。失败返回空串。
 */
export async function getCurrentCity(): Promise<string> {
  try {
    const { latitude, longitude } = await readPosition()
    return await reverseGeocodeCity(latitude, longitude, LOCATE_BUDGET_MS)
  } catch {
    return ''
  }
}

/** @deprecated 请用 getCurrentCity */
export const tryLocateCurrentCity = getCurrentCity
