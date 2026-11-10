// size-exempt: 左滑删除+长按菜单+多选手势状态机一体，强相关不可拆
/**
 * @file 单条账单卡片（左滑删除 / 短按编辑 / 长按打开菜单）
 */
import { memo, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Expense } from '@/types'
import {
  formatExpenseTime,
  isConsumeCloseToCreated,
} from '@/utils/formatRecordTime'
import { getAmountColor, getAmountWashBackground } from '@/utils/getAmountColor'
import { categoryDotColor } from '@/components/business/Summary'
import CreatorBadge from '@/components/business/expense/CreatorBadge'
import { creatorLabel } from '@/components/business/expense/creatorLabel'
import { SelectCheckCircle } from '@/components/ui/SelectModeChrome'
import {
  DELETE_WIDTH,
  LONG_PRESS_MS,
  MOVE_THRESHOLD,
  OPEN_THRESHOLD,
} from './expenseListConstants'
import { suppressGhostClick } from '@/utils/suppressGhostClick'
import { currencyLabel } from '@/utils/currencyDisplay'
import { useCurrencyDisplayMode } from '@/hooks/useCurrencyDisplayMode'
import { useBaseCurrency, useExchangeRates } from '@/hooks/useFx'
import { convertToBase, formatBaseApprox } from '@/utils/fx'

/**
 * @description
 * 单条账单卡片：左滑删除 + 轻触编辑 + 长按打开操作菜单。
 * 多选时保留水彩底与排版，仅叠小圆勾选与轻蒙层。
 */
function TinyLockIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-3 w-3 text-gray-300"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  )
}

function CalendarTinyIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-3 w-3 shrink-0 text-mute"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </svg>
  )
}

const ExpenseCard = memo(function ExpenseCard({
  expense,
  open,
  onOpenChange,
  onEdit,
  onRequestDelete,
  onLongPress,
  onToggleSelect,
  selectMode,
  checked,
  selfId,
  showLock = false,
}: {
  expense: Expense
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: () => void
  onRequestDelete: () => void
  /** 非多选时长按：打开操作菜单（编辑 / 复制 / 多选 / 删除） */
  onLongPress: () => void
  onToggleSelect: () => void
  selectMode: boolean
  checked: boolean
  selfId: string
  /** 创建者开启「保护我的账单」且非本人时显示极淡锁标。 */
  showLock?: boolean
}) {
  const [offset, setOffset] = useState(open ? -DELETE_WIDTH : 0)
  const [dragging, setDragging] = useState(false)
  const startRef = useRef<{ x: number; y: number; open: boolean } | null>(null)
  const movedRef = useRef(false)
  const longPressedRef = useRef(false)
  const holdTimerRef = useRef<number | null>(null)
  const creator = creatorLabel(expense, selfId)
  const consumeLabel = formatExpenseTime(expense.date, expense.time)
  const recordedAt = formatExpenseTime(expense.created)
  const consumeCloseToCreated = isConsumeCloseToCreated(
    expense.date,
    expense.time,
    expense.created,
  )
  const createdMs = Date.parse(
    expense.created.includes('T')
      ? expense.created
      : expense.created.replace(' ', 'T'),
  )
  const updatedMs = Date.parse(
    (expense.updated || expense.created).includes('T')
      ? expense.updated || expense.created
      : (expense.updated || expense.created).replace(' ', 'T'),
  )
  // 更新时间明显晚于创建时间 → 视为编辑过（避开毫秒级系统写入抖动）
  const isEdited =
    Number.isFinite(createdMs) &&
    Number.isFinite(updatedMs) &&
    updatedMs - createdMs > 1500
  /** 消费≈创建时隐藏「记录于」；仅编辑过时保留极淡「已编辑」 */
  const showRecordedAt = Boolean(recordedAt) && !consumeCloseToCreated
  const showFooterMeta = showRecordedAt || isEdited
  const isIncome = expense.transactionType === 'income'
  /** 收入固定极淡薄荷绿；支出仍按金额水彩档 */
  const amountColor = isIncome ? '#bbf7d0' : getAmountColor(expense.amount)
  const categoryDot = isIncome
    ? '#86efac'
    : (amountColor ?? categoryDotColor(expense.category))
  const currencyMode = useCurrencyDisplayMode()
  const baseCurrency = useBaseCurrency()
  const rates = useExchangeRates()
  const currencyText = currencyLabel(expense.currency, currencyMode)
  const converted = convertToBase(
    expense.amount,
    expense.currency,
    baseCurrency,
    rates,
  )
  const showConverted =
    converted != null &&
    expense.currency.trim().toUpperCase() !== baseCurrency.trim().toUpperCase()
  const amountSign = isIncome ? '+' : ''
  const amountTextClass = isIncome
    ? 'text-[2rem] font-medium tabular-nums tracking-tight text-emerald-700/70'
    : 'text-[2rem] font-medium tabular-nums tracking-tight text-ink-deep'

  function clearHoldTimer() {
    if (holdTimerRef.current != null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }

  useEffect(() => {
    if (dragging) return
    setOffset(selectMode ? 0 : open ? -DELETE_WIDTH : 0)
  }, [open, dragging, selectMode])

  useEffect(() => () => clearHoldTimer(), [])

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    if (selectMode) return
    event.currentTarget.setPointerCapture(event.pointerId)
    startRef.current = { x: event.clientX, y: event.clientY, open }
    movedRef.current = false
    longPressedRef.current = false
    clearHoldTimer()
    holdTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true
      clearHoldTimer()
      startRef.current = null
      setDragging(false)
      setOffset(0)
      onOpenChange(false)
      suppressGhostClick()
      onLongPress()
    }, LONG_PRESS_MS)
    setDragging(true)
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (selectMode) return
    const start = startRef.current
    if (!start) return

    const deltaX = event.clientX - start.x
    const deltaY = event.clientY - start.y

    if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaY) > MOVE_THRESHOLD) {
      clearHoldTimer()
      startRef.current = null
      setDragging(false)
      setOffset(start.open ? -DELETE_WIDTH : 0)
      return
    }

    if (Math.abs(deltaX) > MOVE_THRESHOLD) {
      movedRef.current = true
      clearHoldTimer()
      longPressedRef.current = false
    }

    if (deltaX > 0 && !start.open) {
      setOffset(0)
      return
    }

    const base = start.open ? -DELETE_WIDTH : 0
    const next = Math.min(0, Math.max(-DELETE_WIDTH, base + deltaX))
    setOffset(next)
  }

  function finishPointer(event: ReactPointerEvent<HTMLDivElement>) {
    if (selectMode) return
    const start = startRef.current
    clearHoldTimer()
    startRef.current = null
    setDragging(false)

    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // ignore
    }

    if (longPressedRef.current) {
      longPressedRef.current = false
      event.preventDefault()
      event.stopPropagation()
      return
    }

    if (!start) return

    const deltaX = event.clientX - start.x
    const base = start.open ? -DELETE_WIDTH : 0
    const finalOffset = Math.min(0, Math.max(-DELETE_WIDTH, base + deltaX))

    if (movedRef.current) {
      const shouldOpen = finalOffset <= -OPEN_THRESHOLD
      onOpenChange(shouldOpen)
      setOffset(shouldOpen ? -DELETE_WIDTH : 0)
      return
    }

    setOffset(start.open ? -DELETE_WIDTH : 0)

    if (start.open) {
      onOpenChange(false)
      setOffset(0)
      return
    }

    event.preventDefault()
    event.stopPropagation()
    suppressGhostClick()
    onEdit()
  }

  function onPointerCancel(event: ReactPointerEvent<HTMLDivElement>) {
    clearHoldTimer()
    startRef.current = null
    longPressedRef.current = false
    setDragging(false)
    setOffset(open ? -DELETE_WIDTH : 0)
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // ignore
    }
  }

  const cardBody = (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: getAmountWashBackground(amountColor) }}
      />
      {selectMode && checked ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-ink/[0.06]"
        />
      ) : null}
      <div className="relative flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
            <p className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium tabular-nums text-ink-soft">
              <CalendarTinyIcon />
              <span>{consumeLabel || expense.date}</span>
            </p>
            {creator ? <CreatorBadge creator={creator} /> : null}
          </div>
          <p className="truncate text-[17px] font-medium leading-snug text-ink-deep">
            {expense.item}
          </p>
          <p className="flex items-center gap-1.5 text-xs font-light text-mute-warm">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full opacity-70"
              style={{ backgroundColor: categoryDot }}
            />
            {expense.category}
          </p>
          {showFooterMeta ? (
            <p className="flex min-w-0 items-center gap-1 truncate text-[10px] font-light text-mute">
              {showRecordedAt ? (
                <span className="truncate">记录于 {recordedAt}</span>
              ) : null}
              {showRecordedAt && isEdited ? (
                <span
                  aria-hidden="true"
                  className="h-0.5 w-0.5 shrink-0 rounded-full bg-[#d4d4cf]"
                />
              ) : null}
              {isEdited ? (
                <span className="shrink-0 tracking-wide text-hairline">已编辑</span>
              ) : null}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end justify-center gap-1">
          <p className="flex items-baseline gap-0.5 leading-none">
            <span className="text-[10px] font-medium tracking-wide text-mute-warm-soft">
              {currencyText}
            </span>
            <span className={amountTextClass}>
              {amountSign}
              {amountSign ? ' ' : ''}
              {expense.amount}
            </span>
          </p>
          {showConverted ? (
            <p className="text-[10px] font-light tabular-nums text-gray-400">
              {formatBaseApprox(converted, baseCurrency, currencyMode)}
            </p>
          ) : null}
          {expense.isPending ? (
            <span className="text-[11px] font-light text-[#c4a484]">待同步</span>
          ) : expense.paymentMethod || showLock ? (
            <p className="flex items-center gap-1 text-[11px] font-light text-mute">
              {expense.paymentMethod ? <span>{expense.paymentMethod}</span> : null}
              {showLock ? <TinyLockIcon /> : null}
            </p>
          ) : null}
        </div>
      </div>
    </>
  )

  return (
    <div
      className={`relative rounded-xl ${selectMode ? 'ml-2 overflow-visible' : 'overflow-hidden'}`}
      data-expense-card="true"
      data-open={selectMode ? 'false' : open ? 'true' : 'false'}
    >
      {!selectMode ? (
        <div className="absolute inset-y-0 right-0 flex w-[88px] items-stretch">
          <button
            type="button"
            className="flex w-full items-center justify-center bg-[#ffb7c5] text-sm font-light text-white active:opacity-80"
            onClick={(event) => {
              event.stopPropagation()
              onRequestDelete()
            }}
          >
            删除
          </button>
        </div>
      ) : null}

      {selectMode ? (
        <span className="pointer-events-none absolute -left-2 top-1/2 z-20 -translate-y-1/2">
          <SelectCheckCircle checked={checked} />
        </span>
      ) : null}

      <div
        className={`touch-callout-none relative z-[1] overflow-hidden rounded-xl border border-black/[0.03] bg-paper py-4 pr-4 pl-5 shadow-[0_2px_8px_rgba(0,0,0,0.03)] ${
          dragging || selectMode
            ? ''
            : 'transition-[transform,filter] duration-200 ease-out'
        } ${selectMode ? 'active:opacity-90' : 'active:brightness-[0.98]'}`}
        style={
          selectMode
            ? { touchAction: 'pan-y' }
            : {
                transform: `translateX(${offset}px)`,
                touchAction: 'pan-y',
              }
        }
        onClick={
          selectMode
            ? () => {
                onToggleSelect()
              }
            : undefined
        }
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={onPointerCancel}
      >
        {cardBody}
      </div>
    </div>
  )
}, (prev, next) =>
  prev.expense === next.expense &&
  prev.open === next.open &&
  prev.selfId === next.selfId &&
  prev.selectMode === next.selectMode &&
  prev.checked === next.checked &&
  prev.showLock === next.showLock,
)

export default ExpenseCard
