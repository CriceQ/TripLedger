/**
 * @file 快捷标签管理弹窗
 * @description 按分类列出胶囊；+ 新增；点标签可编辑 / 删除；实时写入 localStorage。
 */
import { useMemo, useState } from 'react'
import CenterModal from '@/components/ui/CenterModal'
import { showToast } from '@/components/ui/Toast'
import SettingsQuickTagsCategoryBlock from '@/components/business/settings/SettingsQuickTagsCategoryBlock'
import { useCustomQuickTags } from '@/hooks/useCustomQuickTags'
import {
  DEFAULT_CATEGORY_QUICK_TAGS,
  resolveCategoryQuickTags,
} from '@/lib/expenseMetadata'
import {
  loadCustomQuickTags,
  saveCategoryQuickTags,
  saveCustomQuickTags,
} from '@/lib/storage'
import {
  CATEGORIES,
  INCOME_CATEGORIES,
  type Category,
} from '@/types'

const MANAGE_CATEGORIES: readonly Category[] = [
  ...CATEGORIES,
  ...INCOME_CATEGORIES.filter(
    (c) => !(CATEGORIES as readonly string[]).includes(c),
  ),
]

type TagAction = { category: Category; tag: string }

/**
 * @description 管理面板：旅行/日常共用同一套标签。
 */
export default function SettingsQuickTagsModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const customMap = useCustomQuickTags()
  const [addingFor, setAddingFor] = useState<Category | null>(null)
  const [draftTag, setDraftTag] = useState('')
  const [action, setAction] = useState<TagAction | null>(null)
  const [editText, setEditText] = useState('')

  const rows = useMemo(
    () =>
      MANAGE_CATEGORIES.map((category) => ({
        category,
        tags: [...resolveCategoryQuickTags(category, customMap)],
        isCustom: Object.prototype.hasOwnProperty.call(customMap, category),
      })),
    [customMap],
  )

  function currentTags(category: Category): string[] {
    return [...resolveCategoryQuickTags(category, loadCustomQuickTags())]
  }

  function handleAdd(category: Category) {
    const next = draftTag.trim()
    if (!next) {
      showToast('请输入标签名')
      return
    }
    const list = currentTags(category)
    if (list.includes(next)) {
      showToast('标签已存在')
      return
    }
    saveCategoryQuickTags(category, [...list, next])
    setDraftTag('')
    setAddingFor(null)
    showToast(`已添加「${next}」`)
  }

  function handleDelete(category: Category, tag: string) {
    saveCategoryQuickTags(
      category,
      currentTags(category).filter((item) => item !== tag),
    )
    setAction(null)
    showToast(`已删除「${tag}」`)
  }

  function handleRename(category: Category, from: string, to: string) {
    const next = to.trim()
    if (!next) {
      showToast('标签不能为空')
      return
    }
    const list = currentTags(category)
    if (next !== from && list.includes(next)) {
      showToast('标签已存在')
      return
    }
    saveCategoryQuickTags(
      category,
      list.map((item) => (item === from ? next : item)),
    )
    setAction(null)
    showToast('已更新标签')
  }

  function handleReset(category: Category) {
    const map = { ...loadCustomQuickTags() }
    delete map[category]
    saveCustomQuickTags(map)
    showToast(
      DEFAULT_CATEGORY_QUICK_TAGS[category]
        ? `「${category}」已恢复默认`
        : `「${category}」已清空自定义`,
    )
  }

  return (
    <>
      <CenterModal
        open={open}
        title="快捷标签管理"
        onClose={onClose}
        showFooter={false}
        size="lg"
      >
        <div className="max-h-[70vh] overflow-y-auto px-5 pb-5 pt-1">
          <p className="mb-3 text-[11px] font-light leading-relaxed text-mute">
            旅行与日常账本共用。未自定义的分类使用默认标签；点标签可编辑或删除。
          </p>
          <ul className="flex flex-col gap-4">
            {rows.map(({ category, tags, isCustom }) => (
              <SettingsQuickTagsCategoryBlock
                key={category}
                category={category}
                tags={tags}
                isCustom={isCustom}
                adding={addingFor === category}
                draftTag={draftTag}
                onDraftChange={setDraftTag}
                onStartAdd={() => {
                  setAddingFor(category)
                  setDraftTag('')
                }}
                onCancelAdd={() => {
                  setAddingFor(null)
                  setDraftTag('')
                }}
                onConfirmAdd={() => handleAdd(category)}
                onTagClick={(tag) => {
                  setAction({ category, tag })
                  setEditText(tag)
                }}
                onReset={() => handleReset(category)}
              />
            ))}
          </ul>
        </div>
      </CenterModal>

      <CenterModal
        open={Boolean(action)}
        title="编辑标签"
        onClose={() => setAction(null)}
        showFooter={false}
      >
        {action ? (
          <div className="flex flex-col gap-3 px-5 pb-5 pt-1">
            <input
              className="w-full rounded-xl bg-paper px-3 py-2.5 text-sm text-ink-deep outline-none"
              value={editText}
              maxLength={12}
              onChange={(e) => setEditText(e.target.value)}
            />
            <div className="flex gap-2">
              <button
                type="button"
                className="flex-1 rounded-xl bg-line-soft py-2.5 text-sm font-light text-ink active:opacity-70"
                onClick={() =>
                  handleRename(action.category, action.tag, editText)
                }
              >
                保存
              </button>
              <button
                type="button"
                className="flex-1 rounded-xl bg-rose-50 py-2.5 text-sm font-light text-rose-600 active:opacity-70"
                onClick={() => handleDelete(action.category, action.tag)}
              >
                删除
              </button>
            </div>
          </div>
        ) : null}
      </CenterModal>
    </>
  )
}
