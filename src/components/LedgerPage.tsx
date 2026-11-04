/**
 * @file 账本列表页（创建/加入/邀请/成员/改名/转让/解散）
 * @description
 * 标题一律读 `space.name`；共享账本展示「共享 · X人」与「（群主：…）」。
 * 多弹窗互斥靠 open 条件组合，避免 ActionSheet 与子流程同时露出。
 * 列表先画骨架再并发 enrich 人数/笔数，缩短首屏空白。
 */
/**
 * @file 账本列表页（创建/加入/邀请/成员/改名/转让/解散）
 * @description
 * 标题一律读 `space.name`；共享账本展示「共享 · X人」与「（群主：…）」。
 * 多弹窗互斥靠 open 条件组合，避免 ActionSheet 与子流程同时露出。
 * 列表先画骨架再并发 enrich 人数/笔数，缩短首屏空白。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import PullToRefresh from 'react-simple-pull-to-refresh'
import type { SpaceInfo } from '../api/spaces'
import {
  batchDissolvePrivateSpaces,
  countSpaceExpenses,
  countSpaceMembersFast,
  createSpace,
  INVITE_TTL_SECONDS,
  joinSpaceByInviteCode,
  listSpaceMembers,
  listUserSpaces,
  refreshInviteCode,
  removeSpaceMember,
  renameSpace,
  transferSpaceOwnership,
  type SpaceMemberInfo,
} from '../api/spaces'
import { isRequestAborted, pb } from '../api/pocketbase'
import { useCurrentSpace } from '../hooks/useCurrentSpace'
import { registerLedgerSelectCancel } from '../hooks/ledgerSelectGate'
import { useLongPress } from '../hooks/useLongPress'
import CenterModal from './CenterModal'
import { PullRefreshHint, PullRefreshRefreshing } from './PullRefreshIndicator'
import { showToast } from './Toast'

/** 列表行：SpaceInfo + 卡片所需统计与权限 */
type LedgerRow = SpaceInfo & {
  memberCount: number
  expenseCount: number
  isOwner: boolean
}

/** 「…」更多按钮图标 */
function MoreIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="currentColor"
    >
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  )
}

/** 与记账页 TripPills 加号按钮同款尺寸，保持全局操作控件一致 */
const ledgerAddBtn =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d4d4cf]/40 text-[#787774] active:opacity-70'

/**
 * @description 成员数标签：1 人「仅自己」；多人「共享 · X人」
 * @param props.memberCount 成员数
 */
function MemberBadge({ memberCount }: { memberCount: number }) {
  if (memberCount <= 1) {
    return (
      <span className="inline-flex rounded-full bg-[#f0f0ee] px-2 py-0.5 text-[10px] font-light text-[#b0b8c4]">
        仅自己
      </span>
    )
  }
  return (
    <span className="inline-flex rounded-full bg-[#e8f4fc] px-2 py-0.5 text-[10px] font-light text-[#6b9bb8]">
      共享 · {memberCount}人
    </span>
  )
}

/**
 * @description 批量删除前判定：多人或不属于自己（非群主）视为共享，禁止批量硬删
 */
function isSharedLedger(space: LedgerRow): boolean {
  return space.memberCount > 1 || !space.isOwner
}

/**
 * @description 共享账本旁的群主角标文案；单人账本返回 null（不展示）
 * @param space 列表行
 * @param selfUserId 当前登录用户，用于显示「群主：我」
 */
function ownerBadgeText(space: LedgerRow, selfUserId: string): string | null {
  if (space.memberCount <= 1) return null
  const ownerId = String(space.ownerId ?? '').trim()
  if (ownerId && ownerId === selfUserId) return '（群主：我）'
  const name = String(space.ownerName ?? '').trim()
  if (name) return `（群主：${name}）`
  return '（群主：未知）'
}

/** 多选模式下的圆形勾选指示（非原生 checkbox，便于统一日系样式） */
function CheckBox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
        checked
          ? 'border-[#4a5568] bg-[#4a5568] text-white'
          : 'border-[#d4d4cf] bg-white text-transparent'
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5}>
        <path d="M5.5 12.5 10 17l8.5-9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

/**
 * @description 卡片主标题：强制 `space.name` + 可选群主淡灰角标（同行排列）
 * @param props.space 列表行数据
 * @param props.selfUserId 当前用户，用于「群主：我」
 * @param props.emphasize 当前账本时略加深字色
 */
function LedgerTitle({
  space,
  selfUserId,
  emphasize,
}: {
  space: LedgerRow
  selfUserId: string
  emphasize?: boolean
}) {
  const title = String(space.name ?? '').trim() || '未命名账本'
  const ownerText = ownerBadgeText(space, selfUserId)
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
      <p
        className={`min-w-0 truncate text-base font-light ${
          emphasize ? 'text-[#374151]' : 'text-[#4a5568]'
        }`}
      >
        {title}
      </p>
      {ownerText ? (
        <span className="shrink-0 text-xs font-light text-[#b0b8c4]">{ownerText}</span>
      ) : null}
    </div>
  )
}

/**
 * @description 单本账本卡片：单击切换 / 长按进多选 / 「…」打开操作面板
 * @param props.space 行数据（含人数、笔数、是否群主）
 * @param props.selfUserId 当前登录用户
 * @param props.isCurrent 是否为全局当前账本
 * @param props.selectMode 是否处于批量选择
 * @param props.fireOnRelease false：长按阈值即进多选，避免松手再触发一次 click 切换账本
 */
function LedgerCard({
  space,
  selfUserId,
  isCurrent,
  selectMode,
  checked,
  onActivate,
  onMore,
  onEnterSelect,
  onToggleSelect,
}: {
  space: LedgerRow
  selfUserId: string
  isCurrent: boolean
  selectMode: boolean
  checked: boolean
  onActivate: () => void
  onMore: () => void
  onEnterSelect: () => void
  onToggleSelect: () => void
}) {
  // fireOnRelease:false → 阈值触发；随后 click 需 suppress，否则会误 activate
  const longPress = useLongPress(onEnterSelect, !selectMode, { fireOnRelease: false })
  const title = String(space.name ?? '').trim() || '未命名账本'

  return (
    <div
      className={`flex items-center gap-2 rounded-2xl px-4 py-3.5 select-none transition-all duration-200 active:scale-[0.98] ${
        isCurrent && !selectMode
          ? 'border-2 border-[#64b5f6]/50 bg-[#f0f8ff] active:bg-[#e8f3fc]'
          : checked
            ? 'border-2 border-[#4a5568]/35 bg-[#f7f8fa]'
            : 'border border-[#d4d4cf]/60 bg-white active:bg-[#fafaf8]'
      }`}
      onPointerDown={longPress.onPointerDown}
      onPointerUp={longPress.onPointerUp}
      onPointerLeave={longPress.onPointerLeave}
      onPointerCancel={longPress.onPointerCancel}
    >
      {selectMode ? (
        <button
          type="button"
          className="flex min-h-[3.25rem] min-w-0 flex-1 items-center gap-3 py-0.5 text-left transition-opacity active:opacity-70"
          onClick={() => {
            if (longPress.suppressClickAfterLongPress()) return
            onToggleSelect()
          }}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center">
            <CheckBox checked={checked} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <LedgerTitle space={space} selfUserId={selfUserId} />
              <MemberBadge memberCount={space.memberCount} />
              {isCurrent ? (
                <span className="rounded-md bg-[#4a5568] px-2 py-0.5 text-[10px] font-light text-white">
                  当前
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-[11px] font-light text-[#9ca3af]">
              {space.expenseCount} 笔账单
            </p>
          </div>
        </button>
      ) : (
        <>
          <button
            type="button"
            className="min-w-0 flex-1 cursor-pointer text-left"
            onClick={() => {
              if (longPress.suppressClickAfterLongPress()) return
              onActivate()
            }}
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <LedgerTitle space={space} selfUserId={selfUserId} emphasize={isCurrent} />
              <MemberBadge memberCount={space.memberCount} />
              {isCurrent ? (
                <span className="rounded-md bg-[#4a5568] px-2 py-0.5 text-[10px] font-light text-white">
                  当前
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-[11px] font-light text-[#9ca3af]">
              {space.expenseCount} 笔账单
            </p>
          </button>
          <button
            type="button"
            aria-label={`${title} 更多操作`}
            className={`flex h-9 w-9 shrink-0 items-center justify-center transition-opacity active:opacity-60 ${
              isCurrent ? 'text-[#7aa8c9]' : 'text-[#c4c4c0]'
            }`}
            onClick={(event) => {
              event.stopPropagation()
              if (longPress.suppressClickAfterLongPress(event)) return
              onMore()
            }}
          >
            <MoreIcon />
          </button>
        </>
      )}
    </div>
  )
}

/**
 * @description 账本 Tab 主页面：列表、邀请、成员管理、改名、转让、解散与批量删除
 */
export default function LedgerPage() {
  const {
    currentSpaceId,
    switchSpace,
    onSpaceJoined,
    onLeaveSpace,
    onDissolveSpace,
    refreshSpaces,
  } = useCurrentSpace()

  const userId = String(pb.authStore.record?.id ?? '')

  const [rows, setRows] = useState<LedgerRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  /** 下拉刷新开始时间：用于「刷新太快不 Toast」，避免闪一下提示 */
  const refreshStartedAt = useRef(0)
  /** 请求代数：快速连续刷新时丢弃过期响应，防列表回闪旧数据 */
  const loadGenRef = useRef(0)

  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [joinOpen, setJoinOpen] = useState(false)
  const [joinCode, setJoinCode] = useState('')

  const [actionSpace, setActionSpace] = useState<LedgerRow | null>(null)
  /** 仅用户点「…」才为 true，避免 openMembers 等流程误闪操作面板 */
  const [actionMenuOpen, setActionMenuOpen] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameName, setRenameName] = useState('')
  const renameInputRef = useRef<HTMLInputElement | null>(null)
  const [membersOpen, setMembersOpen] = useState(false)
  const [members, setMembers] = useState<SpaceMemberInfo[]>([])
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteTimeLeft, setInviteTimeLeft] = useState(INVITE_TTL_SECONDS)
  const [inviteExpired, setInviteExpired] = useState(false)
  const [membersLoading, setMembersLoading] = useState(false)
  const [dangerOpen, setDangerOpen] = useState(false)
  const [ownerGateOpen, setOwnerGateOpen] = useState(false)
  const [dissolveConfirmOpen, setDissolveConfirmOpen] = useState(false)
  const [lastOwnedGuardOpen, setLastOwnedGuardOpen] = useState(false)
  const [lastOwnedGuardKind, setLastOwnedGuardKind] = useState<'danger' | 'transfer'>(
    'danger',
  )
  const [memberActionTarget, setMemberActionTarget] = useState<SpaceMemberInfo | null>(
    null,
  )
  const [transferTarget, setTransferTarget] = useState<SpaceMemberInfo | null>(null)
  const [removeTarget, setRemoveTarget] = useState<SpaceMemberInfo | null>(null)

  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [sharedBatchWarnOpen, setSharedBatchWarnOpen] = useState(false)
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false)
  const [batchDeleting, setBatchDeleting] = useState(false)

  const myOwnedSpacesCount = rows.filter(
    (item) => item.isOwner || (item.ownerId && item.ownerId === userId),
  ).length
  const hasNoOwnedSpace = !loading && rows.length > 0 && myOwnedSpacesCount === 0
  const selectedRows = useMemo(
    () => rows.filter((item) => selectedIds.has(item.id)),
    [rows, selectedIds],
  )

  /**
   * @description
   * 拉取账本列表：先用 membership 画出名称骨架，再并发补人数/笔数。
   * silent 模式供下拉刷新——失败向上抛，由调用方 Toast，避免双重提示。
   * @param opts.silent true 时不亮整页 loading，且错误不在此 Toast
   */
  const loadRows = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!userId) {
        setRows([])
        setLoading(false)
        return
      }
      const gen = ++loadGenRef.current
      if (!opts?.silent) setLoading(true)
      try {
        const spaces = await listUserSpaces(userId)
        // 过期响应：用户已触发更新一轮 load
        if (gen !== loadGenRef.current) return
        // 先画名称，再并行补统计（避免等齐所有 count 才首屏）
        const skeleton: LedgerRow[] = spaces.map((space) => ({
          ...space,
          memberCount: 1,
          expenseCount: 0,
          isOwner: Boolean(space.ownerId) && space.ownerId === userId,
        }))
        setRows(skeleton)
        setLoading(false)

        const enriched = await Promise.all(
          spaces.map(async (space) => {
            const [memberCount, expenseCount] = await Promise.all([
              countSpaceMembersFast(space.id),
              countSpaceExpenses(space.id),
            ])
            const ownerUserId = space.ownerId || ''
            // owner 字段缺失时：单人账本默认自己是群主（历史数据兼容）
            const isOwner =
              (ownerUserId && ownerUserId === userId) ||
              (!ownerUserId && memberCount <= 1)
            let ownerName = String(space.ownerName ?? '').trim()
            // expand.owner 偶发空名：共享账本再拉成员列表补群主展示名
            if (memberCount > 1 && !ownerName) {
              try {
                const members = await listSpaceMembers(space.id, ownerUserId || null)
                const owner = members.find((item) => item.isOwner) ?? members[0]
                ownerName = String(owner?.name ?? '').trim()
              } catch {
                // 补名失败保留空串 → UI 显示「群主：未知」，不阻断列表
              }
            }
            return {
              ...space,
              ownerName,
              // 至少显示 1，避免 count API 抖动成 0 误显示「共享 · 0人」
              memberCount: Math.max(memberCount, 1),
              expenseCount,
              isOwner,
            } satisfies LedgerRow
          }),
        )
        if (gen !== loadGenRef.current) return
        setRows(enriched)
      } catch (error) {
        if (gen !== loadGenRef.current) return
        setLoading(false)
        if (opts?.silent) throw error
        // abort 静默：切页/快速刷新常见，勿误报失败
        if (!isRequestAborted(error)) {
          showToast(error instanceof Error ? error.message : '加载账本失败')
        }
      }
    },
    [userId],
  )

  // 登录用户变化或回调重建时重新拉列表；catch 空：错误已在 loadRows 处理
  useEffect(() => {
    void loadRows().catch(() => {})
  }, [loadRows])

  /**
   * @description 下拉刷新：silent 拉列表 + 同步全局 spaces；满 350ms 才 Toast，防极速刷新闪提示
   */
  async function handlePullRefresh() {
    refreshStartedAt.current = Date.now()
    try {
      await loadRows({ silent: true })
      try {
        await refreshSpaces(currentSpaceId)
      } catch {
        // 列表已刷新；全局 Provider 同步失败可忽略
      }
      // 350ms：短于此视为无感刷新，不打扰用户
      if (Date.now() - refreshStartedAt.current >= 350) {
        showToast('数据已更新')
      }
    } catch (error) {
      if (!isRequestAborted(error)) {
        showToast('刷新失败，请检查网络')
      }
    }
  }

  /** Toast/弹窗标题用：只读库内 name */
  function labelOf(space: SpaceInfo | LedgerRow) {
    return String(space.name ?? '').trim() || '未命名账本'
  }

  function handleActivate(space: LedgerRow) {
    if (space.id === currentSpaceId) {
      showToast('当前正在使用该账本')
      return
    }
    switchSpace(space.id)
    showToast(`已切换至「${labelOf(space)}」`)
  }

  const selectHistoryPushed = useRef(false)

  /** 退出多选并清理关联弹窗；处理 Capacitor 返回键与 history 栈残留 */
  function clearSelectUi() {
    setSelectMode(false)
    setSelectedIds(new Set())
    setSharedBatchWarnOpen(false)
    setBatchConfirmOpen(false)
    const wasPushed = selectHistoryPushed.current
    selectHistoryPushed.current = false
    const state = window.history.state as { shilv?: string } | null
    // Capacitor 返回有时不 pop：若仍停在 ledger-select 帧则 replace 掉，避免再按一次才退出 App
    if (wasPushed && state?.shilv === 'ledger-select') {
      window.history.replaceState({ shilv: 'guard' }, '')
    }
  }

  function exitSelectMode() {
    clearSelectUi()
  }

  /**
   * @description 长按进入多选：关掉其它面板，并 push 历史帧让系统返回先退出多选
   */
  function enterSelectMode(space: LedgerRow) {
    setActionMenuOpen(false)
    setAddMenuOpen(false)
    setMembersOpen(false)
    setInviteOpen(false)
    setSelectMode(true)
    setSelectedIds(new Set([space.id]))
    if (!selectHistoryPushed.current) {
      selectHistoryPushed.current = true
      window.history.pushState({ shilv: 'ledger-select' }, '')
    }
  }

  function toggleSelect(spaceId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(spaceId)) next.delete(spaceId)
      else next.add(spaceId)
      return next
    })
  }

  function toggleSelectAll() {
    if (rows.length === 0) return
    if (selectedIds.size === rows.length) {
      setSelectedIds(new Set())
      return
    }
    setSelectedIds(new Set(rows.map((item) => item.id)))
  }

  // 多选时把取消回调注册到全局闸门，供 App 拦截返回键/切 Tab
  useEffect(() => {
    if (!selectMode) {
      registerLedgerSelectCancel(null)
      return
    }
    registerLedgerSelectCancel(() => {
      clearSelectUi()
    })
    return () => registerLedgerSelectCancel(null)
  }, [selectMode])

  /**
   * @description 批量删除入口：共享账本拒批删；删光唯一自有账本则开保护弹窗
   */
  function requestBatchDelete() {
    if (selectedRows.length === 0) {
      showToast('请先选择账本')
      return
    }
    if (selectedRows.some(isSharedLedger)) {
      setSharedBatchWarnOpen(true)
      return
    }
    const ownedSelected = selectedRows.filter((item) => item.isOwner).length
    if (myOwnedSpacesCount - ownedSelected < 1) {
      openLastOwnedGuard('danger')
      return
    }
    setBatchConfirmOpen(true)
  }

  async function confirmBatchDelete() {
    if (batchDeleting || selectedRows.length === 0) return
    if (selectedRows.some(isSharedLedger)) {
      setBatchConfirmOpen(false)
      setSharedBatchWarnOpen(true)
      return
    }
    const ownedSelected = selectedRows.filter((item) => item.isOwner).length
    if (myOwnedSpacesCount - ownedSelected < 1) {
      setBatchConfirmOpen(false)
      openLastOwnedGuard('danger')
      return
    }

    const targets = [...selectedRows]
    const count = targets.length
    setBatchDeleting(true)
    try {
      await batchDissolvePrivateSpaces(targets, userId, {
        knownOwnedCount: myOwnedSpacesCount,
      })
      setBatchConfirmOpen(false)
      exitSelectMode()
      await refreshSpaces(currentSpaceId)
      await loadRows({ silent: true })
      showToast(`已成功删除 ${count} 个账本`)
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '删除失败')
      if (raw.includes('共享账本')) {
        setBatchConfirmOpen(false)
        setSharedBatchWarnOpen(true)
      } else if (raw.includes('至少需要保留')) {
        setBatchConfirmOpen(false)
        openLastOwnedGuard('danger')
      } else {
        showToast(raw)
      }
    } finally {
      setBatchDeleting(false)
    }
  }

  async function handleCreate() {
    const name = createName.trim()
    if (!name) {
      showToast('请输入账本名称')
      return
    }
    if (!userId || busy) return
    setBusy(true)
    try {
      const created = await createSpace(userId, name)
      setCreateOpen(false)
      setCreateName('')
      await onSpaceJoined(created)
      await loadRows()
      showToast(`已创建「${labelOf(created)}」`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '创建失败')
    } finally {
      setBusy(false)
    }
  }

  /**
   * @description 打开改名弹窗；非群主仅 Toast（菜单本身已隐藏入口，双保险）
   */
  function openRename(space: LedgerRow) {
    if (!space.isOwner) {
      showToast('只有群主才能修改账本名称')
      return
    }
    setActionMenuOpen(false)
    setRenameName(String(space.name ?? '').trim())
    setRenameOpen(true)
  }

  /**
   * @description 保存新账本名：空名拒绝；与原名相同则静默关窗不打 API
   */
  async function handleRename() {
    const name = renameName.trim()
    if (!name) {
      showToast('账本名称不能为空')
      return
    }
    if (!userId || !actionSpace || busy) return
    if (!actionSpace.isOwner) {
      showToast('只有群主才能修改账本名称')
      return
    }
    if (name === String(actionSpace.name ?? '').trim()) {
      setRenameOpen(false)
      return
    }
    setBusy(true)
    try {
      await renameSpace(actionSpace.id, userId, name)
      setRenameOpen(false)
      setActionSpace(null)
      await refreshSpaces(actionSpace.id)
      await loadRows()
      showToast('名称已修改')
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '修改失败')
      showToast(raw.startsWith('修改失败') || raw.includes('群主') ? raw : `修改失败：${raw}`)
    } finally {
      setBusy(false)
    }
  }

  // 打开改名弹窗后延迟 50ms focus+select：等 Modal 入场后再选中，移动端键盘更稳
  useEffect(() => {
    if (!renameOpen) return
    const timer = window.setTimeout(() => {
      const input = renameInputRef.current
      if (!input) return
      input.focus()
      input.select()
    }, 50)
    return () => window.clearTimeout(timer)
  }, [renameOpen])

  async function handleJoin() {
    const code = joinCode.trim()
    if (!code) {
      showToast('请输入邀请码')
      return
    }
    if (code.length !== 6) {
      showToast('请输入 6 位邀请码')
      return
    }
    if (!userId || busy) return
    setBusy(true)
    try {
      const joined = await joinSpaceByInviteCode(userId, code)
      await onSpaceJoined(joined)
      setJoinCode('')
      setJoinOpen(false)
      await loadRows()
      showToast(`已加入「${labelOf(joined)}」`)
    } catch (error) {
      const status =
        error && typeof error === 'object' && 'status' in error
          ? (error as { status?: number }).status
          : undefined
      showToast(
        status === 404 || status === 400
          ? '邀请码无效或已过期'
          : error instanceof Error
            ? error.message
            : '加入失败',
      )
    } finally {
      setBusy(false)
    }
  }

  function resetInviteCountdown() {
    setInviteTimeLeft(INVITE_TTL_SECONDS)
    setInviteExpired(false)
  }

  /**
   * @description 打开邀请：每次重新 refreshInviteCode，缩短旧码被转发的窗口
   */
  async function openInvite(space: LedgerRow) {
    setActionMenuOpen(false)
    setMembersOpen(false)
    setMemberActionTarget(null)
    setTransferTarget(null)
    setRemoveTarget(null)
    setActionSpace(space)
    setInviteCode('')
    resetInviteCountdown()
    setInviteOpen(true)
    setInviteLoading(true)
    try {
      const withCode = await refreshInviteCode(space)
      setInviteCode(withCode.inviteCode)
      setActionSpace({ ...space, ...withCode })
      resetInviteCountdown()
    } catch (error) {
      setInviteOpen(false)
      showToast(error instanceof Error ? error.message : '无法生成邀请码')
    } finally {
      setInviteLoading(false)
    }
  }

  // 邀请码倒计时：有码且未过期时每秒 -1；到 0 标记过期迫使对方重新生成
  useEffect(() => {
    if (!inviteOpen || inviteExpired || inviteLoading || !inviteCode) return
    const timer = window.setInterval(() => {
      setInviteTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer)
          setInviteExpired(true)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => {
      window.clearInterval(timer)
    }
  }, [inviteOpen, inviteExpired, inviteLoading, inviteCode])

  /** 打开成员列表；失败则关窗，避免空列表误操作转让/移出 */
  async function openMembers(space: LedgerRow) {
    setActionMenuOpen(false)
    setActionSpace(space)
    setMemberActionTarget(null)
    setMembers([])
    setMembersOpen(true)
    setMembersLoading(true)
    try {
      const list = await listSpaceMembers(space.id, space.ownerId)
      setMembers(list)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '加载成员失败')
      setMembersOpen(false)
    } finally {
      setMembersLoading(false)
    }
  }

  function closeInvite() {
    setInviteOpen(false)
    setInviteExpired(false)
    setInviteTimeLeft(INVITE_TTL_SECONDS)
    setActionSpace(null)
  }

  function closeMembers() {
    setMembersOpen(false)
    setMemberActionTarget(null)
    setTransferTarget(null)
    setRemoveTarget(null)
  }

  function dangerLabel(space: LedgerRow): string {
    if (!space.isOwner) return '退出该账本'
    return space.memberCount <= 1 ? '删除账本' : '解散账本'
  }

  function dangerTitle(space: LedgerRow): string {
    const name = labelOf(space)
    if (!space.isOwner) return `确认退出「${name}」吗？`
    if (space.memberCount <= 1) return `确认删除「${name}」吗？`
    return `确认解散「${name}」吗？`
  }

  function dangerBody(space: LedgerRow): string {
    if (!space.isOwner) return '退出后将不再看到该账本的账单与成员'
    if (space.memberCount <= 1) return '将删除该账本内全部账单数据，且不可恢复'
    return `该账本已分享给 ${space.memberCount} 人，解散将清空所有人的数据，是否继续？`
  }

  function isLastOwnedSpace(space: LedgerRow): boolean {
    if (!space.isOwner) return false
    return myOwnedSpacesCount <= 1
  }

  function openLastOwnedGuard(kind: 'danger' | 'transfer') {
    setLastOwnedGuardKind(kind)
    setDangerOpen(false)
    setDissolveConfirmOpen(false)
    setOwnerGateOpen(false)
    setMemberActionTarget(null)
    setTransferTarget(null)
    setRemoveTarget(null)
    setLastOwnedGuardOpen(true)
  }

  function blockLastOwned(
    kind: 'danger' | 'transfer' = 'danger',
    space: LedgerRow | null = actionSpace,
  ): boolean {
    if (!space || !isLastOwnedSpace(space)) return false
    openLastOwnedGuard(kind)
    return true
  }

  /**
   * @description
   * 危险操作分流：唯一自有 → 保护弹窗；共享群主 → 转让/解散门闸；否则进确认退出/删除。
   */
  function openDangerOrGate(space: LedgerRow) {
    // 最后一本自有账本：禁止删/解散，避免用户掉到零账本
    if (space.isOwner && isLastOwnedSpace(space)) {
      openLastOwnedGuard('danger')
      return
    }
    // 共享账本群主不能「退出」，只能转让或解散
    if (space.isOwner && space.memberCount > 1) {
      showToast('你是群主，无法直接退出。请先转让群主或解散账本。')
      setOwnerGateOpen(true)
      return
    }
    setDangerOpen(true)
  }

  /**
   * @description 确认退出（成员）或删除私人账本（群主且单人）；共享群主路径不应落到这里
   */
  async function confirmDanger() {
    if (!actionSpace || busy) return
    const space = actionSpace
    if (space.isOwner && space.memberCount > 1) {
      setDangerOpen(false)
      showToast('你是群主，无法直接退出。请先转让群主或解散账本。')
      setOwnerGateOpen(true)
      return
    }
    if (space.isOwner && blockLastOwned('danger', space)) return

    setBusy(true)
    try {
      if (space.isOwner) {
        await onDissolveSpace(space)
        setDangerOpen(false)
        setOwnerGateOpen(false)
        setActionSpace(null)
        await loadRows()
        showToast('账本已删除')
      } else {
        await onLeaveSpace(space)
        setDangerOpen(false)
        setActionSpace(null)
        await loadRows()
        showToast('已退出账本')
      }
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '操作失败')
      showToast(
        raw.startsWith('退出失败') || raw.startsWith('解散失败') || raw.startsWith('转让失败')
          ? raw
          : `操作失败：${raw}`,
      )
    } finally {
      setBusy(false)
    }
  }

  /**
   * @description 确认解散共享账本（级联删依赖 PB schema）；仍受「唯一自有」保护
   */
  async function confirmDissolveShared() {
    if (!actionSpace || busy) return
    if (blockLastOwned('danger', actionSpace)) return
    const space = actionSpace
    setBusy(true)
    try {
      await onDissolveSpace(space)
      setDangerOpen(false)
      setOwnerGateOpen(false)
      setDissolveConfirmOpen(false)
      setMembersOpen(false)
      setActionSpace(null)
      await loadRows()
      showToast('账本已解散')
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '操作失败')
      showToast(raw.startsWith('解散失败') ? raw : `操作失败：${raw}`)
    } finally {
      setBusy(false)
    }
  }

  /** 发起转让：先过「唯一自有」闸，再打开确认弹窗 */
  function requestTransfer(member: SpaceMemberInfo) {
    if (!actionSpace) return
    if (blockLastOwned('transfer', actionSpace)) return
    setMemberActionTarget(null)
    setTransferTarget(member)
  }

  function requestRemove(member: SpaceMemberInfo) {
    setMemberActionTarget(null)
    setRemoveTarget(member)
  }

  async function confirmTransfer() {
    if (!actionSpace || !transferTarget || busy || !userId) return
    const space = actionSpace
    if (blockLastOwned('transfer', space)) return
    const target = transferTarget
    setBusy(true)
    try {
      await transferSpaceOwnership(space.id, userId, target.userId)
      setTransferTarget(null)
      const updated: LedgerRow = {
        ...space,
        ownerId: target.userId,
        isOwner: false,
      }
      setActionSpace(updated)
      const list = await listSpaceMembers(space.id, target.userId)
      setMembers(list)
      await loadRows()
      showToast('转让成功')
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '转让失败')
      showToast(
        raw.includes('无法转让唯一账本') || raw.startsWith('转让失败')
          ? raw
          : `转让失败：${raw}`,
      )
    } finally {
      setBusy(false)
    }
  }

  async function confirmRemove() {
    if (!actionSpace || !removeTarget || busy || !userId) return
    const space = actionSpace
    const target = removeTarget
    setBusy(true)
    try {
      await removeSpaceMember(space.id, userId, target.userId)
      setRemoveTarget(null)
      const list = await listSpaceMembers(space.id, space.ownerId)
      setMembers(list)
      setActionSpace({
        ...space,
        memberCount: Math.max(list.length, 1),
      })
      await loadRows()
      showToast('已移出')
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '移出失败')
      showToast(raw.startsWith('移出失败') ? raw : `移出失败：${raw}`)
    } finally {
      setBusy(false)
    }
  }

  async function copyInvite() {
    if (inviteExpired) {
      showToast('邀请码已过期，请先刷新')
      return
    }
    if (!inviteCode) return
    try {
      await navigator.clipboard.writeText(inviteCode)
      showToast('已复制')
    } catch {
      showToast(`邀请码：${inviteCode}`)
    }
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <header
        className="z-40 flex w-full shrink-0 items-start justify-between gap-3 bg-[#f5f5f4] px-6 pb-2"
        style={{ paddingTop: 'calc(var(--sat, 1.75rem) + 0.5rem)' }}
      >
        {selectMode ? (
          <>
            <div className="flex min-w-0 items-center gap-3 pt-1">
              <h1 className="font-sans text-xl font-extralight tracking-wide text-[#4a5568]">
                已选择 {selectedIds.size} 项
              </h1>
              <button
                type="button"
                className="shrink-0 text-sm font-light text-[#7a8a9e] transition-opacity active:opacity-60"
                onClick={toggleSelectAll}
              >
                {selectedIds.size === rows.length && rows.length > 0 ? '取消全选' : '全选'}
              </button>
            </div>
            <button
              type="button"
              className="shrink-0 px-1 pt-1 text-sm font-light text-[#787774] transition-opacity active:opacity-60"
              onClick={exitSelectMode}
            >
              取消
            </button>
          </>
        ) : (
          <>
            <div className="min-w-0">
              <h1 className="font-sans text-2xl font-extralight tracking-wide text-[#4a5568]">
                我的账本
              </h1>
              <p className="mt-1 truncate text-xs font-light text-[#9ca3af]">
                {rows.length > 0
                  ? `共 ${rows.length} 本 · 切换与共享`
                  : '新建或加入账本'}
              </p>
            </div>
            <button
              type="button"
              aria-label="新建或加入账本"
              className={`${ledgerAddBtn} mt-1`}
              onClick={() => setAddMenuOpen(true)}
            >
              +
            </button>
          </>
        )}
      </header>

      <PullToRefresh
        onRefresh={handlePullRefresh}
        isPullable={!selectMode && !batchDeleting}
        pullingContent={<PullRefreshHint />}
        refreshingContent={<PullRefreshRefreshing />}
        pullDownThreshold={68}
        maxPullDownDistance={96}
        resistance={1.4}
        backgroundColor="transparent"
        className="ledger-ptr min-h-0 flex-1"
      >
        <div className={`space-y-5 px-6 pb-4 ${selectMode ? 'pb-32' : ''}`}>
          {hasNoOwnedSpace ? (
            <p className="rounded-xl border border-[#e8d9a8]/70 bg-[#f7f1da]/70 px-3 py-2 text-[11px] font-light leading-relaxed text-[#8a7a4a]">
              你目前没有自己创建的账本。建议点右上角「+」新建一个私人账本，退出他人账本时也会自动为你保留一个默认账本。
            </p>
          ) : null}

          {loading ? (
            <p className="py-10 text-center text-sm font-light text-[#b0b8c4]">加载中…</p>
          ) : rows.length === 0 ? (
            <p className="py-10 text-center text-sm font-light text-[#b0b8c4]">暂无账本</p>
          ) : (
            <ul className="space-y-2.5">
              {rows.map((space) => (
                <li key={space.id}>
                  <LedgerCard
                    space={space}
                    selfUserId={userId}
                    isCurrent={space.id === currentSpaceId}
                    selectMode={selectMode}
                    checked={selectedIds.has(space.id)}
                    onActivate={() => handleActivate(space)}
                    onMore={() => {
                      setMemberActionTarget(null)
                      setActionSpace(space)
                      setActionMenuOpen(true)
                    }}
                    onEnterSelect={() => enterSelectMode(space)}
                    onToggleSelect={() => toggleSelect(space.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </PullToRefresh>

      {selectMode ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-16 z-40 px-4 pb-4">
          <div className="pointer-events-auto mx-auto max-w-lg rounded-2xl bg-[#fafaf8]/95 px-1 py-1">
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-center rounded-xl border border-[#d4a0a0]/40 bg-[#d4a0a0]/20 text-sm font-light text-[#d4a0a0] transition-opacity active:opacity-70 disabled:opacity-50"
              disabled={batchDeleting || selectedIds.size === 0}
              onClick={requestBatchDelete}
            >
              {batchDeleting ? '删除中…' : '删除所选'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Batch delete: shared ledger blocked */}
      <CenterModal
        open={sharedBatchWarnOpen}
        title="无法批量删除"
        onClose={() => setSharedBatchWarnOpen(false)}
        showFooter={false}
      >
        <div className="space-y-4 px-5 pb-5 pt-1">
          <p className="text-center text-xs font-light leading-relaxed text-[#9ca3af]">
            所选账本中包含共享账本。为保证数据安全，请单独进入账本进行解散或退出操作。
          </p>
          <button
            type="button"
            className="min-h-10 w-full text-sm font-light text-[#9ca3af]"
            onClick={() => setSharedBatchWarnOpen(false)}
          >
            知道了
          </button>
        </div>
      </CenterModal>

      {/* Batch delete confirm */}
      <CenterModal
        open={batchConfirmOpen}
        title="确认删除"
        onClose={() => {
          if (batchDeleting) return
          setBatchConfirmOpen(false)
        }}
        onConfirm={() => {
          void confirmBatchDelete()
        }}
        confirmLabel={batchDeleting ? '删除中…' : '彻底删除'}
        cancelLabel="取消"
        confirmDisabled={batchDeleting || selectedRows.length === 0}
      >
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          确认彻底删除这 {selectedRows.length} 个账本及所有账单数据吗？
        </p>
      </CenterModal>

      {/* 右上角 + ：新建 / 加入 */}
      <CenterModal
        open={addMenuOpen && !selectMode}
        title="账本"
        onClose={() => setAddMenuOpen(false)}
        showFooter={false}
      >
        <div className="px-2 pb-3 pt-1">
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
            onClick={() => {
              setAddMenuOpen(false)
              setCreateName('')
              setCreateOpen(true)
            }}
          >
            新建账本
          </button>
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
            onClick={() => {
              setAddMenuOpen(false)
              setJoinCode('')
              setJoinOpen(true)
            }}
          >
            通过邀请码加入
          </button>
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#9ca3af] transition-colors active:bg-[#fafaf8]"
            onClick={() => setAddMenuOpen(false)}
          >
            取消
          </button>
        </div>
      </CenterModal>

      {/* Action sheet（…）：邀请 / 成员 / 改名 / 删除解散 */}
      <CenterModal
        open={
          actionMenuOpen &&
          Boolean(actionSpace) &&
          !renameOpen &&
          !inviteOpen &&
          !membersOpen &&
          !dangerOpen &&
          !ownerGateOpen &&
          !dissolveConfirmOpen &&
          !lastOwnedGuardOpen &&
          !memberActionTarget &&
          !transferTarget &&
          !removeTarget
        }
        title={actionSpace ? labelOf(actionSpace) : '账本'}
        onClose={() => {
          setActionMenuOpen(false)
          setActionSpace(null)
        }}
        showFooter={false}
      >
        {actionSpace ? (
          <div className="px-2 pb-3 pt-1">
            <button
              type="button"
              className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
              disabled={busy}
              onClick={() => {
                void openMembers(actionSpace)
              }}
            >
              查看成员
            </button>
            <button
              type="button"
              className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
              disabled={busy}
              onClick={() => {
                setActionMenuOpen(false)
                void openInvite(actionSpace)
              }}
            >
              邀请成员
            </button>
            {actionSpace.isOwner ? (
              <button
                type="button"
                className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
                disabled={busy}
                onClick={() => openRename(actionSpace)}
              >
                修改名称
              </button>
            ) : null}
            <div className="mx-3 border-t border-[#e9e9e7]" />
            <button
              type="button"
              className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#d4a0a0] transition-colors active:bg-[#fafaf8]"
              disabled={busy}
              onClick={() => {
                setActionMenuOpen(false)
                openDangerOrGate(actionSpace)
              }}
            >
              {actionSpace.isOwner && actionSpace.memberCount > 1
                ? '解散账本'
                : dangerLabel(actionSpace)}
            </button>
            <button
              type="button"
              className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#9ca3af] transition-colors active:bg-[#fafaf8]"
              onClick={() => {
                setActionMenuOpen(false)
                setActionSpace(null)
              }}
            >
              取消
            </button>
          </div>
        ) : null}
      </CenterModal>

      {/* Rename ledger (owner only) */}
      <CenterModal
        open={renameOpen && Boolean(actionSpace)}
        title="修改账本名称"
        onClose={() => {
          if (busy) return
          setRenameOpen(false)
        }}
        onConfirm={() => {
          void handleRename()
        }}
        confirmLabel="保存"
        cancelLabel="取消"
        confirmDisabled={busy}
      >
        <div className="px-5 pb-2 pt-1">
          <input
            ref={renameInputRef}
            className="h-11 w-full rounded-lg border border-[#d4d4cf]/80 bg-white px-3 text-sm font-light text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400/40"
            placeholder="账本名称"
            maxLength={32}
            value={renameName}
            disabled={busy}
            onChange={(event) => setRenameName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              void handleRename()
            }}
          />
        </div>
      </CenterModal>

      {/* Create */}
      <CenterModal
        open={createOpen}
        title="新建账本"
        onClose={() => {
          if (busy) return
          setCreateOpen(false)
        }}
        onConfirm={() => {
          void handleCreate()
        }}
        confirmLabel="创建"
        cancelLabel="取消"
        confirmDisabled={busy}
      >
        <div className="px-5 pb-2 pt-1">
          <input
            className="h-11 w-full rounded-lg border border-[#d4d4cf]/80 bg-[#fafaf8] px-3 text-sm font-light text-[#4a5568] outline-none placeholder:text-[#9ca3af] focus:border-gray-400/40"
            placeholder="账本名称"
            maxLength={32}
            value={createName}
            autoFocus
            onChange={(event) => setCreateName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              void handleCreate()
            }}
          />
        </div>
      </CenterModal>

      {/* Join by invite code */}
      <CenterModal
        open={joinOpen}
        title="通过邀请码加入"
        onClose={() => {
          if (busy) return
          setJoinOpen(false)
        }}
        onConfirm={() => {
          void handleJoin()
        }}
        confirmLabel="加入"
        cancelLabel="取消"
        confirmDisabled={busy}
      >
        <div className="px-5 pb-2 pt-1">
          <input
            className="h-11 w-full rounded-lg border border-[#d4d4cf]/80 bg-[#fafaf8] px-3 text-center text-sm font-light tracking-[0.28em] text-[#4a5568] outline-none placeholder:tracking-normal placeholder:text-[#9ca3af] focus:border-gray-400/40"
            inputMode="numeric"
            maxLength={6}
            placeholder="输入 6 位邀请码"
            value={joinCode}
            autoFocus
            onChange={(event) =>
              setJoinCode(event.target.value.replace(/\D/g, '').slice(0, 6))
            }
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              void handleJoin()
            }}
          />
        </div>
      </CenterModal>

      {/* Members */}
      <CenterModal
        open={
          membersOpen &&
          !inviteOpen &&
          !memberActionTarget &&
          !transferTarget &&
          !removeTarget &&
          !lastOwnedGuardOpen
        }
        title="账本成员"
        onClose={() => {
          closeMembers()
          setActionSpace(null)
        }}
        showFooter={false}
      >
        <div className="space-y-0.5 px-5 pb-5 pt-2">
          {membersLoading ? (
            <p className="py-8 text-center text-sm font-light text-[#b0b8c4]">加载中…</p>
          ) : (
            members.map((member) => {
              const isSelf = member.userId === userId
              const canManage =
                Boolean(actionSpace?.isOwner) && !isSelf && !member.isOwner
              const rowClass =
                'flex w-full items-center gap-3 py-2.5 text-left transition-opacity'
              const content = (
                <>
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#d4d4cf]/50 bg-[#fafaf8] text-xs font-light text-[#4a5568]">
                    {member.letter}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <p className="truncate text-sm font-light text-[#4a5568]">
                        {member.name}
                      </p>
                      {isSelf ? (
                        <span className="shrink-0 text-[11px] font-light text-[#9ca3af]">
                          我
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] font-light text-[#9ca3af]">
                      {member.email || '—'}
                    </p>
                  </div>
                  {member.isOwner ? (
                    <span className="shrink-0 rounded-full bg-[#4a5568]/10 px-2 py-0.5 text-[11px] font-light text-[#4a5568]">
                      群主
                    </span>
                  ) : canManage ? (
                    <span className="shrink-0 text-[11px] font-light text-[#c4c4c0]">›</span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-[#fafaf8] px-2 py-0.5 text-[11px] font-light text-[#787774]">
                      成员
                    </span>
                  )}
                </>
              )
              return canManage ? (
                <button
                  key={member.id}
                  type="button"
                  className={`${rowClass} cursor-pointer active:opacity-70`}
                  disabled={busy}
                  onClick={() => setMemberActionTarget(member)}
                >
                  {content}
                </button>
              ) : (
                <div key={member.id} className={rowClass}>
                  {content}
                </div>
              )
            })
          )}
          {!membersLoading && members.length <= 1 ? (
            <p className="px-1 pb-1 pt-3 text-center text-[11px] font-light text-[#c4c4c0]">
              暂无其他成员，快去邀请吧
            </p>
          ) : null}
          <div className="mt-4 space-y-2">
            <button
              type="button"
              className={`flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-light transition-opacity active:opacity-70 disabled:opacity-50 ${
                members.length <= 1
                  ? 'bg-[#4a5568] text-white'
                  : 'border border-[#4a5568]/20 text-[#4a5568]'
              }`}
              disabled={busy || !actionSpace}
              onClick={() => {
                if (!actionSpace) return
                const space = actionSpace
                closeMembers()
                void openInvite(space)
              }}
            >
              邀请新成员
            </button>
            <button
              type="button"
              className="min-h-10 w-full text-sm font-light text-[#9ca3af] transition-opacity active:opacity-70"
              onClick={() => {
                closeMembers()
                setActionSpace(null)
              }}
            >
              关闭
            </button>
          </div>
        </div>
      </CenterModal>

      {/* Member secondary actions（群主点他人） */}
      <CenterModal
        open={Boolean(memberActionTarget)}
        title={memberActionTarget ? memberActionTarget.name : '成员'}
        onClose={() => {
          if (busy) return
          setMemberActionTarget(null)
        }}
        showFooter={false}
      >
        <div className="px-2 pb-3 pt-1">
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#4a5568] transition-colors active:bg-[#fafaf8]"
            disabled={busy}
            onClick={() => {
              if (!memberActionTarget) return
              requestTransfer(memberActionTarget)
            }}
          >
            设为群主
          </button>
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#d4a0a0] transition-colors active:bg-[#fafaf8]"
            disabled={busy}
            onClick={() => {
              if (!memberActionTarget) return
              requestRemove(memberActionTarget)
            }}
          >
            移出账本
          </button>
          <button
            type="button"
            className="flex min-h-11 w-full items-center px-3 text-left text-sm font-light text-[#9ca3af] transition-colors active:bg-[#fafaf8]"
            onClick={() => setMemberActionTarget(null)}
          >
            取消
          </button>
        </div>
      </CenterModal>

      {/* Invite */}
      <CenterModal
        open={inviteOpen}
        title="邀请好友"
        onClose={closeInvite}
        showFooter={false}
      >
        <div className="space-y-5 px-5 pb-5 pt-2">
          <p className="text-sm font-light text-[#787774]">
            把邀请码发给对方，对方在账本页输入即可加入。
          </p>
          <p
            className={`text-center text-4xl font-light tracking-[0.2em] text-[#4a5568] ${
              inviteExpired || inviteLoading ? 'opacity-30' : ''
            }`}
          >
            {inviteLoading ? '······' : inviteCode || '------'}
          </p>
          <div className="space-y-0">
            <p className="text-center text-[11px] font-light text-[#9ca3af]">
              {inviteLoading
                ? '正在生成邀请码…'
                : inviteExpired
                  ? '邀请码已过期'
                  : `剩余 ${inviteTimeLeft} 秒`}
            </p>
            {!inviteExpired && !inviteLoading ? (
              <div className="mx-auto my-2 h-0.5 w-full max-w-[220px] overflow-hidden rounded-full bg-[#d4d4cf]/40">
                <div
                  className="h-full rounded-full bg-[#4a5568]/50 transition-all duration-1000 ease-linear"
                  style={{
                    width: `${Math.max(0, (inviteTimeLeft / INVITE_TTL_SECONDS) * 100)}%`,
                  }}
                />
              </div>
            ) : null}
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              className="min-h-11 flex-1 text-sm font-light text-[#787774]"
              onClick={closeInvite}
            >
              关闭
            </button>
            <button
              type="button"
              className="min-h-11 flex-1 text-sm font-light text-[#787774]"
              disabled={!actionSpace || inviteLoading}
              onClick={() => {
                if (!actionSpace) return
                void openInvite(actionSpace)
              }}
            >
              刷新
            </button>
            <button
              type="button"
              className="min-h-11 flex-1 text-sm font-light text-[#4a5568]"
              disabled={inviteLoading || inviteExpired}
              onClick={() => {
                void copyInvite()
              }}
            >
              复制
            </button>
          </div>
        </div>
      </CenterModal>

      {/* Leave / dissolve confirm (member leave, or owner delete when alone) */}
      <CenterModal
        open={dangerOpen && Boolean(actionSpace)}
        title={actionSpace ? dangerTitle(actionSpace) : '确认'}
        onClose={() => {
          if (busy) return
          setDangerOpen(false)
        }}
        onConfirm={() => {
          void confirmDanger()
        }}
        confirmLabel={actionSpace ? dangerLabel(actionSpace) : '确定'}
        cancelLabel="取消"
        confirmDisabled={busy || !actionSpace}
      >
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          {actionSpace ? dangerBody(actionSpace) : ''}
        </p>
      </CenterModal>

      {/* Owner cannot leave shared ledger directly */}
      <CenterModal
        open={ownerGateOpen && Boolean(actionSpace)}
        title="无法直接退出"
        onClose={() => {
          if (busy) return
          setOwnerGateOpen(false)
        }}
        showFooter={false}
      >
        <div className="space-y-4 px-5 pb-5 pt-1">
          <p className="text-center text-xs font-light leading-relaxed text-[#9ca3af]">
            你是群主，无法直接退出。请先转让群主或解散账本。
          </p>
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-center rounded-xl border border-[#4a5568]/20 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
            disabled={busy || !actionSpace}
            onClick={() => {
              setOwnerGateOpen(false)
              if (actionSpace && blockLastOwned('transfer', actionSpace)) return
              if (actionSpace) void openMembers(actionSpace)
            }}
          >
            去转让
          </button>
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-center rounded-xl border border-[#d4a0a0]/40 text-sm font-light text-[#d4a0a0] transition-opacity active:opacity-70"
            disabled={busy}
            onClick={() => {
              setOwnerGateOpen(false)
              if (actionSpace && blockLastOwned('danger', actionSpace)) return
              setDissolveConfirmOpen(true)
            }}
          >
            去解散
          </button>
          <button
            type="button"
            className="min-h-10 w-full text-sm font-light text-[#9ca3af]"
            onClick={() => setOwnerGateOpen(false)}
          >
            取消
          </button>
        </div>
      </CenterModal>

      {/* Shared-ledger dissolve confirm (from owner gate) */}
      <CenterModal
        open={dissolveConfirmOpen && Boolean(actionSpace)}
        title={actionSpace ? `确认解散「${labelOf(actionSpace)}」吗？` : '确认解散'}
        onClose={() => {
          if (busy) return
          setDissolveConfirmOpen(false)
        }}
        onConfirm={() => {
          void confirmDissolveShared()
        }}
        confirmLabel="解散账本"
        cancelLabel="取消"
        confirmDisabled={busy || !actionSpace}
      >
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          {actionSpace
            ? `该账本已分享给 ${actionSpace.memberCount} 人，解散将清空所有人的数据，是否继续？`
            : ''}
        </p>
      </CenterModal>

      {/* Last owned ledger cannot be deleted / transferred */}
      <CenterModal
        open={lastOwnedGuardOpen}
        title={lastOwnedGuardKind === 'transfer' ? '无法转让' : '无法删除/解散'}
        onClose={() => setLastOwnedGuardOpen(false)}
        showFooter={false}
      >
        <div className="space-y-4 px-5 pb-5 pt-1">
          <p className="text-center text-xs font-light leading-relaxed text-[#9ca3af]">
            {lastOwnedGuardKind === 'transfer'
              ? '你至少需要保留一个由自己创建的账本，无法转让唯一账本。请先新建一个账本。'
              : '你至少需要保留一个由自己创建的账本。请先新建一个账本，再对本账本进行操作。'}
          </p>
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-center rounded-xl border border-[#4a5568]/20 text-sm font-light text-[#4a5568] transition-opacity active:opacity-70"
            onClick={() => {
              setLastOwnedGuardOpen(false)
              setActionSpace(null)
              setCreateName('')
              setCreateOpen(true)
            }}
          >
            去新建账本
          </button>
          <button
            type="button"
            className="min-h-10 w-full text-sm font-light text-[#9ca3af]"
            onClick={() => setLastOwnedGuardOpen(false)}
          >
            知道了
          </button>
        </div>
      </CenterModal>

      {/* Transfer confirm */}
      <CenterModal
        open={Boolean(transferTarget)}
        title={
          transferTarget
            ? `确认将群主转让给 ${transferTarget.name} 吗？`
            : '转让群主'
        }
        onClose={() => {
          if (busy) return
          setTransferTarget(null)
        }}
        onConfirm={() => {
          void confirmTransfer()
        }}
        confirmLabel="确认转让"
        cancelLabel="取消"
        confirmDisabled={busy || !transferTarget}
      >
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          转让后你将变为普通成员，对方将获得解散与邀请管理权限。
        </p>
      </CenterModal>

      {/* Remove member confirm */}
      <CenterModal
        open={Boolean(removeTarget)}
        title={removeTarget ? `确认移出 ${removeTarget.name} 吗？` : '移出成员'}
        onClose={() => {
          if (busy) return
          setRemoveTarget(null)
        }}
        onConfirm={() => {
          void confirmRemove()
        }}
        confirmLabel="移出"
        cancelLabel="取消"
        confirmDisabled={busy || !removeTarget}
      >
        <p className="px-5 py-3 text-center text-xs font-light leading-relaxed text-[#9ca3af]">
          移出后对方将无法再查看该账本的账单。
        </p>
      </CenterModal>
    </div>
  )
}
