/**
 * @file 行程封面分发壳
 * @description 按全局偏好在邮票风 / 明信片风之间切换，交互 props 原样下传。
 */
import TripCardPostcard from '@/components/business/trip/TripCardPostcard'
import TripCardStamp from '@/components/business/trip/TripCardStamp'
import type { TripCardViewProps } from '@/components/business/trip/tripCardTypes'
import { useTripCardStyle } from '@/hooks/useTripCardStyle'

/**
 * @description 根据 `trip_card_style` 渲染对应皮肤；切换后足迹列表即时刷新。
 */
export default function TripCard(props: TripCardViewProps) {
  const style = useTripCardStyle()
  if (style === 'postcard') {
    return <TripCardPostcard {...props} />
  }
  return <TripCardStamp {...props} />
}
