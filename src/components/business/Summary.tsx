/**
 * @file 兼容入口：汇总卡已拆至 components/business/summary/
 */
import { categoryAccent } from '@/config/theme'

export { default } from '@/components/business/summary/Summary'

export function categoryDotColor(category: string): string {
  return categoryAccent(category)
}
