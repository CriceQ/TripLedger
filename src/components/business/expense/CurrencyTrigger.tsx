/**
 * @file 金额旁的币种下拉
 */
import { useEffect, useId, useRef, useState } from 'react'
import { CURRENCIES } from '@/types'
import { DROPDOWN_PANEL_COMPACT } from '@/components/ui/dropdownStyles'

/**
 * @description
 * 金额旁的币种下拉：独立组件是为了隔离 open 状态，
 * 避免整表重渲时下拉闪烁。
 * @param props.value 当前币种
 * @param props.onChange 选中后回写表单
 * @returns 币种按钮；打开时附带列表
 */
export default function CurrencyTrigger({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  // 打开时监听外部点击与 Escape，关闭菜单；关闭时不挂监听，减少全局事件负担。
  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative z-20 shrink-0">
      {/* z-20：币种菜单要盖住下方明细卡片（z-10），否则一点击就被挡住 */}
      <button
        type="button"
        className="text-base font-medium tracking-wide text-[#787774] transition-opacity active:opacity-70"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
      >
        {value}
      </button>
      {open ? (
        <ul id={listId} role="listbox" className={DROPDOWN_PANEL_COMPACT}>
          {CURRENCIES.map((currency) => (
            <li key={currency}>
              <button
                type="button"
                role="option"
                aria-selected={currency === value}
                className={`flex min-h-10 w-full items-center px-3 text-left text-sm font-light ${
                  currency === value ? 'text-[#37352f]' : 'text-[#787774]'
                }`}
                onClick={() => {
                  onChange(currency)
                  setOpen(false)
                }}
              >
                {currency}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
