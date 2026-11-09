/**
 * @file 日常行程快捷说明标签
 * @description 点选后覆盖 item；极短高亮反馈；不抢输入框焦点。
 */
import { useEffect, useState } from 'react'

type DailyQuickTagsProps = {
  tags: readonly string[]
  activeValue: string
  onPick: (tag: string) => void
}

/** @description 横向浅灰胶囊；餐饮/交通由父组件决定是否挂载，可自动折行。 */
export default function DailyQuickTags({
  tags,
  activeValue,
  onPick,
}: DailyQuickTagsProps) {
  const [flash, setFlash] = useState<string | null>(null)

  useEffect(() => {
    if (!flash) return
    const timer = window.setTimeout(() => setFlash(null), 220)
    return () => window.clearTimeout(timer)
  }, [flash])

  if (tags.length === 0) return null

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="快捷说明">
      {tags.map((tag) => {
        const value = activeValue.trim()
        // 旅行交通保存后可能是「机票（北京 - 上海）」；回填时仍应点亮对应标签
        const lit =
          flash === tag ||
          value === tag ||
          value.startsWith(`${tag}（`)
        return (
          <button
            key={tag}
            type="button"
            className={`rounded-full px-3 py-1.5 text-xs font-light transition-transform active:scale-95 ${
              lit
                ? 'bg-[#e2e8f0] text-[#475569]'
                : 'bg-[#f1f5f9] text-[#64748b]'
            }`}
            onMouseDown={(event) => {
              // 避免抢焦点导致系统键盘弹出
              event.preventDefault()
            }}
            onClick={() => {
              setFlash(tag)
              onPick(tag)
            }}
          >
            {tag}
          </button>
        )
      })}
    </div>
  )
}
