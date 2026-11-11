/**
 * @file 全局自定义快捷标签
 * @description 设置页改标签后，记账表单即时刷新（localStorage + useSyncExternalStore）。
 */
import { useSyncExternalStore } from 'react'
import {
  loadCustomQuickTags,
  subscribeCustomQuickTags,
  type CustomQuickTagsMap,
} from '@/lib/storage'
import { resolveCategoryQuickTags } from '@/lib/expenseMetadata'
import type { Category } from '@/types'

/**
 * @description 当前自定义快捷标签整表（未自定义的分类不在表内）。
 */
export function useCustomQuickTags(): CustomQuickTagsMap {
  return useSyncExternalStore(
    subscribeCustomQuickTags,
    loadCustomQuickTags,
    () => ({}) as CustomQuickTagsMap,
  )
}

/**
 * @description 某分类最终展示的快捷标签（自定义优先，否则默认兜底）。
 */
export function useCategoryQuickTags(category: Category | ''): readonly string[] {
  const custom = useCustomQuickTags()
  return resolveCategoryQuickTags(category, custom)
}
