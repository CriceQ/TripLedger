/**
 * @file 账单列表（左滑删除 / 短按编辑 / 长按菜单）
 * @description
 * 手势在卡片内完成：纵向交给页面滚动，横向只允许左滑露出删除。
 * 删除一律先确认。创建者角标只读本地 PocketBase authStore，不发请求，因此没有网络异常分支。
 * resetKey 变化时收起已滑开的卡片，避免切换筛选后残留删除条。
 */
import { memo, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { pb } from '../api/pocketbase'
import type { Expense } from '../types'
import { formatRecordTime } from '../utils/formatRecordTime'
import ActionSheet from './ActionSheet'
import CenterModal from './CenterModal'
import { categoryDotColor } from './Summary'

/** 左滑露出的删除按钮宽度（px），与 DOM w-[88px] 保持一致。 */
const DELETE_WIDTH = 88
/** 松手时判定「打开删除」的水平位移阈值（px）。 */
const OPEN_THRESHOLD = 40
/** 超过此位移才视为拖动，避免轻触被当成滑动。 */
const MOVE_THRESHOLD = 10
/** 长按超过此时长（ms）后松手 → 打开操作菜单（避免菜单出现在手指下方）。 */
const LONG_PRESS_MS = 450

type ExpenseListProps = {
  expenses: Expense[]
  /** 外部切换行程/筛选时递增，用于强制收起已滑开的卡片。 */
  resetKey?: number
  onEdit: (id: string) => void
  onDelete: (id: string) => void
}

/**
 * @description
 * 解析创建者角标文案：无 id 视为旧数据不展示；
 * 与当前登录用户同 id 显示「我」，否则取姓名首字。
 * @param expense 账单
 * @param selfId 当前登录用户 id；空串表示 auth 未就绪
 * @returns 角标数据；没有创建者 id 时返回 null（不展示）
 */
function creatorLabel(
  expense: Expense,
  selfId: string,
): { initial: string; name: string; isSelf: boolean } | null {
  const id = expense.createdById?.trim()
  if (!id) return null
  if (selfId && id === selfId) {
    return { initial: '我', name: '我', isSelf: true }
  }
  // 成员名缺失时用「成员」兜底，避免空白气泡；首字仍空时用「·」，防止圆点里空白。
  const name = expense.createdByName?.trim() || '成员'
  return { initial: name.charAt(0) || '·', name, isSelf: false }
}

/**
 * @description 自己/单字名只显示圆点；多字名再跟截断全名，省横向空间。
 * @param props.creator creatorLabel 的结果
 * @returns 创建者角标
 */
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

/**
 * @description
 * 单条账单卡片：左滑删除 + 轻触编辑 + 长按出菜单。
 * memo 比较 expense 引用 / open / selfId，避免列表滚动时无关卡侧重渲。
 * 不比较回调：父级每次 map 都新建函数，纳入比较会让 memo 失效。
 * @param props.expense 当前账单（按引用比较）
 * @param props.open 删除条是否滑开
 * @param props.selfId 当前用户 id，用于「我」角标
 * @returns 可滑动的账单卡片
 */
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

  // 非拖动时把视觉位移同步到 open 状态（父级强制关闭时也生效）。
  useEffect(() => {
    if (dragging) return
    setOffset(open ? -DELETE_WIDTH : 0)
  }, [open, dragging])

  // 卸载时清定时器，防止长按回调打到已卸载组件。
  useEffect(() => () => clearHoldTimer(), [])

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    // 仅主指针（左键/单指），忽略右键。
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

    // 纵向主导 → 交给页面滚动，取消本次手势。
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
      // 已判定为滑动则取消长按，避免滑完又弹出菜单。
      longPressedRef.current = false
    }

    // 未打开时禁止右滑（只能左滑露出删除）。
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
      // 指针可能已被浏览器提前释放，忽略 InvalidStateError。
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

    // 长按松手再开菜单：菜单不会出现在手指正下方。
    if (longPressedRef.current) {
      longPressedRef.current = false
      event.preventDefault()
      onOpenChange(false)
      setOffset(0)
      onLongPressMenu()
      return
    }

    // 已打开时轻触：收起删除条，不进入编辑。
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
      // 取消手势时捕获可能已失效，忽略即可。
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
          // 允许纵向滚动，横向由我们自己处理。
          touchAction: 'pan-y',
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {/* 金额侧淡粉洗色，与账本品牌强调色呼应；宽度约 42% 只盖住金额列，避免洗掉左侧标题 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-[42%] bg-gradient-to-l from-[#f5dde2]/90 to-transparent"
        />
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
              <p className="shrink-0 whitespace-nowrap text-[11px] font-light text-[#c4c0ba]">
                {/* 日期时间为空串时仍回退 date，避免时间行整段空白 */}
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

/**
 * @description 账单列表：左滑删除、短按编辑、长按 ActionSheet，删除前二次确认。
 * @param props.expenses 当前筛选后的账单
 * @param props.resetKey 切换上下文时收起滑开项
 * @param props.onEdit 进入编辑
 * @param props.onDelete 确认删除后回调
 * @returns 卡片列表，以及操作菜单和删除确认弹窗
 */
export default function ExpenseList({
  expenses,
  resetKey = 0,
  onEdit,
  onDelete,
}: ExpenseListProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [sheetId, setSheetId] = useState<string | null>(null)
  // 只同步读 PocketBase authStore（本地缓存，不发请求，无网络异常分支）；auth 未就绪时 id 为空串，creatorLabel 会按「非自己」处理。
  const selfId = String(pb.authStore.record?.id ?? '')
  const sheetExpense = sheetId
    ? expenses.find((item) => item.id === sheetId)
    : undefined

  // 行程或筛选切换时 resetKey 递增，强制收起已滑开的删除条，避免新列表仍露删除按钮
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

      {/* 项目名缺失或账单已不在列表时，标题回落「账单操作」，避免顶栏空白 */}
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
              // 走同一套确认弹窗，避免 ActionSheet 直接硬删。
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
