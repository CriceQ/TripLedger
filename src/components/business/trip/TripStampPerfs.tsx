/**
 * @file 邮票齿孔障眼法
 * @description
 * 不用 mask：用与页面 canvas 同色的小圆点盖在卡片边缘 / 中缝，
 * 视觉上像被咬掉一圈半圆。pointer-events-none，不影响点击。
 */

const DOT =
  'block h-2 w-2 shrink-0 rounded-full bg-canvas'

/** 顶/底横排圆点数量（略内收，避免与四角竖排重叠） */
const H_COUNT = 13
/** 左/右竖排 */
const V_COUNT = 8
/** 左图右文中缝 */
const MID_COUNT = 9

function DotRow({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={DOT} />
      ))}
    </>
  )
}

/**
 * @description 盖在卡片外层 relative 容器上的齿孔层（勿放进 overflow-hidden 内）。
 */
export default function TripStampPerfs() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
      {/* 顶边：向上半露 */}
      <div className="absolute left-3 right-3 top-0 flex -translate-y-1/2 justify-between">
        <DotRow count={H_COUNT} />
      </div>
      {/* 底边 */}
      <div className="absolute bottom-0 left-3 right-3 flex translate-y-1/2 justify-between">
        <DotRow count={H_COUNT} />
      </div>
      {/* 左边 */}
      <div className="absolute bottom-3 left-0 top-3 flex -translate-x-1/2 flex-col justify-between">
        <DotRow count={V_COUNT} />
      </div>
      {/* 右边 */}
      <div className="absolute bottom-3 right-0 top-3 flex translate-x-1/2 flex-col justify-between">
        <DotRow count={V_COUNT} />
      </div>
      {/* 中缝：对齐左栏 58% */}
      <div className="absolute bottom-3 left-[58%] top-3 flex -translate-x-1/2 flex-col justify-between">
        <DotRow count={MID_COUNT} />
      </div>
    </div>
  )
}
