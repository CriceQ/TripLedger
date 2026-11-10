/**
 * @file 新建 / 加入 / 改名账本
 */
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
  createSpace,
  joinSpaceByInviteCode,
  renameSpace,
  type SpaceInfo,
} from '@/api/spaces'
import type { LedgerRow } from '@/components/business/ledger/types'
import { labelOf } from '@/components/business/ledger/types'
import { showToast } from '@/components/ui/Toast'
import type { SpaceType } from '@/types'

type Args = {
  userId: string
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
  actionSpace: LedgerRow | null
  setActionSpace: Dispatch<SetStateAction<LedgerRow | null>>
  setActionMenuOpen: Dispatch<SetStateAction<boolean>>
  loadRows: (opts?: { silent?: boolean }) => Promise<void>
  onSpaceJoined: (space: SpaceInfo) => void | Promise<void>
  refreshSpaces: (preferredSpaceId?: string | null) => void | Promise<void>
}

export function useLedgerCreateJoinRename({
  userId,
  busy,
  setBusy,
  actionSpace,
  setActionSpace,
  setActionMenuOpen,
  loadRows,
  onSpaceJoined,
  refreshSpaces,
}: Args) {
  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createSpaceType, setCreateSpaceType] = useState<SpaceType>('travel')
  const [joinOpen, setJoinOpen] = useState(false)
  const [joinCode, setJoinCode] = useState('')
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameName, setRenameName] = useState('')
  const renameInputRef = useRef<HTMLInputElement | null>(null)

  async function handleCreate() {
    const name = createName.trim()
    if (!name) {
      showToast('请输入账本名称')
      return
    }
    if (!userId || busy) return
    setBusy(true)
    try {
      const created = await createSpace(userId, name, createSpaceType)
      setCreateOpen(false)
      setCreateName('')
      setCreateSpaceType('travel')
      await onSpaceJoined(created)
      await loadRows({ silent: true })
      showToast(`已创建「${labelOf(created, userId)}」`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '创建失败')
    } finally {
      setBusy(false)
    }
  }

  function openRename(space: LedgerRow) {
    if (!space.isOwner) {
      showToast('只有群主才能修改账本名称')
      return
    }
    setActionMenuOpen(false)
    setRenameName(String(space.name ?? '').trim())
    setRenameOpen(true)
  }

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
      await loadRows({ silent: true })
      showToast('名称已修改')
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error ?? '修改失败')
      showToast(raw.startsWith('修改失败') || raw.includes('群主') ? raw : `修改失败：${raw}`)
    } finally {
      setBusy(false)
    }
  }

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

  /**
   * @description 用邀请码加入。可传入扫码得到的码，避免 setState 尚未落盘就提交。
   */
  async function handleJoin(codeOverride?: string) {
    const code = (codeOverride ?? joinCode).trim()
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
    setJoinCode(code)
    try {
      const joined = await joinSpaceByInviteCode(userId, code)
      await onSpaceJoined(joined)
      setJoinCode('')
      setJoinOpen(false)
      await loadRows({ silent: true })
      showToast(`已加入「${labelOf(joined, userId)}」`)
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

  return {
    createOpen,
    setCreateOpen,
    createName,
    setCreateName,
    createSpaceType,
    setCreateSpaceType,
    joinOpen,
    setJoinOpen,
    joinCode,
    setJoinCode,
    renameOpen,
    setRenameOpen,
    renameName,
    setRenameName,
    renameInputRef,
    handleCreate,
    openRename,
    handleRename,
    handleJoin,
  }
}
