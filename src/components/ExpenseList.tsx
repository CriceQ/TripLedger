import { memo, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { pb } from '../api/pocketbase'
import type { Expense } from '../types'
import { formatRecordTime } from '../utils/formatRecordTime'
import ActionSheet from './ActionSheet'
import CenterModal from './CenterModal'
import { categoryDotColor } from './Summary'

const DELETE_WIDTH = 88
const OPEN_THRESHOLD = 40
const MOVE_THRESHOLD = 10
/** Hold longer than this, then release → open action menu. */
const LONG_PRESS_MS = 450

type ExpenseListProps = {
  expenses: Expense[]
  resetKey?: number
  onEdit: (id: string) => void
  onDelete: (id: string) => void
}

function creatorLabel(
  expense: Expense,
  selfId: string,
): { initial: string; name: string; isSelf: boolean } | null {
  const id = expense.createdById?.trim()
  if (!id) return null
  if (selfId && id === selfId) {
    return { initial: '我', name: '我', isSelf: true }
  }
  const name = expense.createdByName?.trim() || '成员'
  return { initial: name.charAt(0) || '·', name, isSelf: false }
}

function CreatorBadge({
  creator,
}: {
  creator: { initial: string; name: string; isSelf: boolean }
}) {
  if (creator.isSelf || creator.name === '我' || creator.name.length <= 1) {
    return (
      <span
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#f0f0ec] text-[10px] font-light leading-none text-[#9ca3af]"
        title={creator.isSelf || creator.name === '我' ? '我' : creator.name}
      >
        {creator.isSelf || creator.name === '我' ? '我' : creator.initial}
      </span>
    )
  }

  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs font-light text-[#787774]">
      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#f0f0ec] text-[10px] font-light leading-none text-[#9ca3af]">
        {creator.initial}
      </span>
      <span className="truncate whitespace-nowrap">{creator.name}</span>
    </span>
  )
}

const ExpenseCard = memo(function ExpenseCard({
  expense,
  open,
  onOpenChange,
  onEdit,
  onRequestDelete,
  onLongPressMenu,
  selfId,
}: {
  expense: Expense
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: () => void
  onRequestDelete: () => void
  onLongPressMenu: () => void
  selfId: string
}) {
  const [offset, setOffset] = useState(open ? -DELETE_WIDTH : 0)
  const [dragging, setDragging] = useState(false)
  const startRef = useRef<{ x: number; y: number; open: boolean } | null>(null)
  const movedRef = useRef(false)
  const longPressedRef = useRef(false)
  const holdTimerRef = useRef<number | null>(null)
  const when = [expense.date, expense.time].filter(Boolean).join(' ')
  const creator = creatorLabel(expense, selfId)
  const recordedAt = formatRecordTime(expense.created)

  function clearHoldTimer() {
    if (holdTimerRef.current != null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }

  useEffect(() => {
    if (dragging) return
    setOffset(open ? -DELETE_WIDTH : 0)
  }, [open, dragging])

  useEffect(() => () => clearHoldTimer(), [])

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    startRef.current = { x: event.clientX, y: event.clientY, open }
    movedRef.current = false
    longPressedRef.current = false
    clearHoldTimer()
    holdTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true
    }, LONG_PRESS_MS)
    setDragging(true)
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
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
    const start = startRef.current
    clearHoldTimer()
    startRef.current = null
    setDragging(false)

    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // already released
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

    // Long-press → open action menu on release (avoid menu under finger).
    if (longPressedRef.current) {
      longPressedRef.current = false
      event.preventDefault()
      onOpenChange(false)
      setOffset(0)
      onLongPressMenu()
      return
    }

    if (start.open) {
      onOpenChange(false)
      setOffset(0)
      return
    }

    onEdit()
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    finishPointer(event)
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

  return (
    <div
      className="relative overflow-hidden rounded-xl"
      data-expense-card="true"
      data-open={open ? 'true' : 'false'}
    >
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

      <div
        className={`touch-callout-none relative z-[1] overflow-hidden rounded-xl border border-[#d4d4cf]/40 bg-white py-4 pr-4 pl-5 shadow-[0_2px_8px_rgba(0,0,0,0.03)] ${
          dragging ? '' : 'transition-transform duration-200 ease-out'
        }`}
        style={{
          transform: `translateX(${offset}px)`,
          touchAction: 'pan-y',
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {/* Soft blush behind amount — matches the ledger accent wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-[42%] bg-gradient-to-l from-[#f5dde2]/90 to-transparent"
        />
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
              <p className="shrink-0 whitespace-nowrap text-[11px] font-light text-[#c4c0ba]">
                {when || expense.date}
              </p>
              {creator ? <CreatorBadge creator={creator} /> : null}
            </div>
            <p className="truncate text-[17px] font-medium leading-snug text-[#1f2937]">
              {expense.item}
            </p>
            <p className="flex items-center gap-1.5 text-xs font-light text-[#787774]">
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full opacity-45"
                style={{ backgroundColor: categoryDotColor(expense.category) }}
              />
              {expense.category}
            </p>
            {recordedAt ? (
              <p className="truncate text-[10px] font-light text-[#9b9a97]/80">
                记录于 {recordedAt}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-col items-end justify-center gap-1">
            <p className="flex items-baseline gap-0.5 leading-none">
              <span className="text-[10px] font-medium tracking-wide text-[#9b9a97]">
                {expense.currency}
              </span>
              <span className="text-[2rem] font-semibold tabular-nums tracking-tight text-[#111827]">
                {expense.amount}
              </span>
            </p>
            {expense.isPending ? (
              <span className="text-[11px] font-light text-[#c4a484]">待同步</span>
            ) : expense.paymentMethod ? (
              <p className="text-[11px] font-light text-[#b0b8c4]">
                {expense.paymentMethod}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}, (prev, next) =>
  prev.expense === next.expense &&
  prev.open === next.open &&
  prev.selfId === next.selfId,
)

export default function ExpenseList({
  expenses,
  resetKey = 0,
  onEdit,
  onDelete,
}: ExpenseListProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [sheetId, setSheetId] = useState<string | null>(null)
  const selfId = String(pb.authStore.record?.id ?? '')
  const sheetExpense = sheetId
    ? expenses.find((item) => item.id === sheetId)
    : undefined

  useEffect(() => {
    setOpenId(null)
  }, [resetKey])

  if (expenses.length === 0) {
    return <p className="text-sm font-light text-[#9ca3af]">还没有记录</p>
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        {expenses.map((expense) => (
          <ExpenseCard
            key={expense.id}
            expense={expense}
            open={openId === expense.id}
            onOpenChange={(next) => setOpenId(next ? expense.id : null)}
            onEdit={() => {
              setOpenId(null)
              onEdit(expense.id)
            }}
            onRequestDelete={() => setConfirmId(expense.id)}
            onLongPressMenu={() => {
              setOpenId(null)
              setSheetId(expense.id)
            }}
            selfId={selfId}
          />
        ))}
      </div>

      <ActionSheet
        open={Boolean(sheetId)}
        title={sheetExpense?.item?.trim() || '账单操作'}
        onClose={() => setSheetId(null)}
        actions={[
          {
            label: '编辑',
            onClick: () => {
              const id = sheetId
              setSheetId(null)
              if (id) onEdit(id)
            },
          },
          {
            label: '删除',
            danger: true,
            onClick: () => {
              const id = sheetId
              setSheetId(null)
              if (id) setConfirmId(id)
            },
          },
        ]}
      />

      <CenterModal
        open={Boolean(confirmId)}
        title="删除这笔账单？"
        onClose={() => setConfirmId(null)}
        onConfirm={() => {
          if (!confirmId) return
          onDelete(confirmId)
          setConfirmId(null)
          setOpenId(null)
        }}
        confirmLabel="确认删除"
        cancelLabel="取消"
      >
        <p className="px-5 py-3 text-center text-xs font-light text-[#9ca3af]">
          删除后无法恢复
        </p>
      </CenterModal>
    </>
  )
}
