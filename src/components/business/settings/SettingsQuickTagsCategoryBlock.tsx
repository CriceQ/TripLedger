/**
 * @file 快捷标签管理 · 单分类块
 */
import type { Category } from '@/types'

type Props = {
  category: Category
  tags: string[]
  isCustom: boolean
  adding: boolean
  draftTag: string
  onDraftChange: (value: string) => void
  onStartAdd: () => void
  onCancelAdd: () => void
  onConfirmAdd: () => void
  onTagClick: (tag: string) => void
  onReset: () => void
}

/**
 * @description 分类标题 + 胶囊列表 + 添加输入。
 */
export default function SettingsQuickTagsCategoryBlock({
  category,
  tags,
  isCustom,
  adding,
  draftTag,
  onDraftChange,
  onStartAdd,
  onCancelAdd,
  onConfirmAdd,
  onTagClick,
  onReset,
}: Props) {
  return (
    <li>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink-deep">{category}</p>
        {isCustom ? (
          <button
            type="button"
            className="text-[11px] font-light text-mute active:opacity-60"
            onClick={onReset}
          >
            恢复默认
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {tags.map((tag) => (
          <button
            key={tag}
            type="button"
            className="rounded-full bg-line-soft px-3 py-1.5 text-xs font-light text-ink-soft active:opacity-70"
            onClick={() => onTagClick(tag)}
          >
            {tag}
          </button>
        ))}
        {adding ? (
          <span className="flex min-w-[7rem] items-center gap-1 rounded-full bg-paper px-2 py-1">
            <input
              autoFocus
              className="w-20 bg-transparent text-xs text-ink-deep outline-none"
              value={draftTag}
              maxLength={12}
              placeholder="新标签"
              onChange={(e) => onDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onConfirmAdd()
                if (e.key === 'Escape') onCancelAdd()
              }}
            />
            <button
              type="button"
              className="text-[11px] text-ink"
              onClick={onConfirmAdd}
            >
              加
            </button>
          </span>
        ) : (
          <button
            type="button"
            aria-label={`为${category}添加标签`}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-hairline text-sm text-mute active:opacity-70"
            onClick={onStartAdd}
          >
            +
          </button>
        )}
      </div>
    </li>
  )
}
