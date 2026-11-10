/**
 * @file 日常支出构成 · 环形色块放大渲染
 * @description 选中色块外半径外扩约 6px，无描边、无黄框。
 */
import { Sector, type PieSectorDataItem } from 'recharts'

const EXPAND_PX = 6

/**
 * @description 将 Sector 几何属性规范为 number，避免百分比字符串进计算
 */
function asRadius(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/**
 * @description 选中态：外半径外扩；未选中：原尺寸。stroke 必须为 none。
 */
export function renderBreakdownSector(
  props: PieSectorDataItem,
  expanded: boolean,
) {
  const innerRadius = asRadius(props.innerRadius)
  const outerRadius = asRadius(props.outerRadius)
  return (
    <Sector
      cx={props.cx}
      cy={props.cy}
      innerRadius={innerRadius}
      outerRadius={expanded ? outerRadius + EXPAND_PX : outerRadius}
      startAngle={props.startAngle}
      endAngle={props.endAngle}
      fill={props.fill}
      stroke="none"
      cornerRadius={typeof props.cornerRadius === 'number' ? props.cornerRadius : 4}
      style={{
        outline: 'none',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
      }}
    />
  )
}
