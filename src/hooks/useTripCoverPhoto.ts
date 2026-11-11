/**
 * @file 行程封面实景图加载
 * @description 必应图预加载成功后淡入；失败保留本地 SVG 兜底。
 */
import { useEffect, useState } from 'react'
import {
  bingScenicUrl,
  extractCityKeyword,
  loadedScenicUrls,
  preloadScenic,
  svgCoverFor,
} from '@/utils/tripCover'

/**
 * @description 按行程名解析封面 URL，并跟踪实景是否就绪。
 */
export function useTripCoverPhoto(tripName: string) {
  const cityKeyword = extractCityKeyword(tripName)
  const bingSrc = bingScenicUrl(cityKeyword)
  const svgSrc = svgCoverFor(tripName)
  const [photoReady, setPhotoReady] = useState(() => loadedScenicUrls.has(bingSrc))

  useEffect(() => {
    let cancelled = false
    if (loadedScenicUrls.has(bingSrc)) {
      setPhotoReady(true)
      return
    }
    setPhotoReady(false)
    void preloadScenic(bingSrc).then((ok) => {
      if (!cancelled) setPhotoReady(ok)
    })
    return () => {
      cancelled = true
    }
  }, [bingSrc])

  return { bingSrc, svgSrc, photoReady }
}
