/**
 * @file 新手引导文案与线描插画
 */
import type { ReactNode } from 'react'

export type OnboardingSlide = {
  title: string
  body: string
  art: ReactNode
}

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.4,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

/** 私有云：服务器机箱 + 锁 */
function ArtCloud() {
  return (
    <svg viewBox="0 0 120 100" className="h-36 w-36 text-[#4a5568]" aria-hidden="true">
      <rect x="34" y="28" width="52" height="44" rx="4" {...stroke} />
      <path d="M42 40h36M42 50h36M42 60h20" {...stroke} />
      <circle cx="74" cy="60" r="3" {...stroke} />
      <path d="M60 18v10M52 22h16" {...stroke} />
      <path d="M54 72v6a6 6 0 0 0 12 0v-6" {...stroke} />
      <rect x="52" y="68" width="16" height="10" rx="2" {...stroke} />
    </svg>
  )
}

/** 旅伴：两人剪影 + 链接点 */
function ArtInvite() {
  return (
    <svg viewBox="0 0 120 100" className="h-36 w-36 text-[#4a5568]" aria-hidden="true">
      <circle cx="40" cy="32" r="10" {...stroke} />
      <path d="M22 68c2-14 10-20 18-20s16 6 18 20" {...stroke} />
      <circle cx="80" cy="32" r="10" {...stroke} />
      <path d="M62 68c2-14 10-20 18-20s16 6 18 20" {...stroke} />
      <circle cx="52" cy="48" r="3" {...stroke} />
      <circle cx="68" cy="48" r="3" {...stroke} />
      <path d="M55 48h10" {...stroke} />
    </svg>
  )
}

/** 表单字段 + 预算仪表 */
function ArtBudget() {
  return (
    <svg viewBox="0 0 120 100" className="h-36 w-36 text-[#4a5568]" aria-hidden="true">
      <rect x="22" y="18" width="76" height="64" rx="6" {...stroke} />
      <path d="M34 34h52M34 46h40M34 58h28" {...stroke} />
      <circle cx="78" cy="58" r="12" {...stroke} />
      <path d="M78 58l8-6" {...stroke} />
      <path d="M70 66h16" {...stroke} className="text-[#e8a0a8]" />
    </svg>
  )
}

export const ONBOARDING_SLIDES: OnboardingSlide[] = [
  {
    title: '你的私有云账本',
    body: '告别广告与追踪。拾旅的数据完全保存在你自己的服务器上，多端实时同步，安全感拉满。',
    art: <ArtCloud />,
  },
  {
    title: '邀请旅伴，一起记账',
    body: '在「账本」页新建一个共享账本，生成邀请码发给你的另一半。TA 加入后，每一笔花销都会实时同步。',
    art: <ArtInvite />,
  },
  {
    title: '专属表单，智能预算',
    body: '选择「交通」或「住宿」时，表单会自动切换专属字段。设置好行程预算，超支时卡片会变红提醒你哦！',
    art: <ArtBudget />,
  },
]
