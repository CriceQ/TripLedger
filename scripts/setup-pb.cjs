/**
 * 用途：初始化 PocketBase 群组结构（spaces、space_members），并把 trips / expenses / users 的规则改成按成员可见。
 *
 * 前置环境变量：
 *   PB_URL，或 VITE_POCKETBASE_URL（都没有则用 http://127.0.0.1:8090）
 *   ADMIN_EMAIL、ADMIN_PASSWORD（缺失时会在终端询问；密码输入不回显）
 *
 * 危险操作：已存在的 spaces / space_members 会跳过创建，但 trips、expenses 的 API 规则会被覆盖为成员规则，
 * expenses.space / trips.space 会打开 cascadeDelete，users 的 list/view 会放宽到同账本成员。
 * 不要对已经手工收紧过规则的生产库盲目重跑。
 *
 *   set ADMIN_EMAIL=你的管理员邮箱
 *   set ADMIN_PASSWORD=你的管理员密码
 *   node scripts/setup-pb.cjs
 */

const readline = require('node:readline/promises')
const { stdin: input, stdout: output } = require('node:process')
const PocketBase = require('pocketbase/cjs')

const MEMBER_RULE = 'space.space_members_via_space.user ?= @request.auth.id'
const AUTH_RULE = '@request.auth.id != ""'
const CO_MEMBER_USER_VIEW =
  'id = @request.auth.id || (@collection.space_members.user ?= id && @collection.space_members:auth.user ?= @request.auth.id && @collection.space_members.space ?= @collection.space_members:auth.space)'

function env(name) {
  const value = process.env[name]
  return typeof value === 'string' && value.trim() ? value.trim() : ''
}

async function ask(question, { silent = false } = {}) {
  if (!silent) {
    const rl = readline.createInterface({ input, output })
    const answer = await rl.question(question)
    rl.close()
    return answer.trim()
  }

  // 密码不回显：Windows / Unix 尽量隐藏输入
  output.write(question)
  return await new Promise((resolve) => {
    const chunks = []
    const wasRaw = input.isRaw
    if (typeof input.setRawMode === 'function') input.setRawMode(true)
    const onData = (buf) => {
      const s = buf.toString('utf8')
      if (s === '\r' || s === '\n') {
        input.off('data', onData)
        if (typeof input.setRawMode === 'function') input.setRawMode(!!wasRaw)
        output.write('\n')
        resolve(chunks.join('').trim())
        return
      }
      if (s === '\u0003') {
        output.write('\n')
        process.exit(1)
      }
      if (s === '\u0008' || s === '\u007f') {
        chunks.pop()
        return
      }
      chunks.push(s)
      output.write('*')
    }
    input.on('data', onData)
  })
}

async function findCollection(pb, name) {
  const list = await pb.collections.getFullList()
  return list.find((item) => item.name === name) || null
}

async function ensureSpaces(pb) {
  const existing = await findCollection(pb, 'spaces')
  if (existing) {
    // Why: 集合已在线上就不再创建，避免丢掉已有字段和数据。
    console.log('[ok] spaces 已存在，跳过创建')
    return existing
  }
  const created = await pb.collections.create({
    name: 'spaces',
    type: 'base',
    listRule: AUTH_RULE,
    viewRule: AUTH_RULE,
    createRule: AUTH_RULE,
    updateRule: AUTH_RULE,
    deleteRule: AUTH_RULE,
    fields: [{ name: 'name', type: 'text', required: true }],
  })
  console.log('[ok] 已创建 spaces')
  return created
}

async function ensureSpaceMembers(pb, spacesId, usersId) {
  const existing = await findCollection(pb, 'space_members')
  if (existing) {
    // Why: 成员表已存在则保留现有规则和字段，只由后续脚本去收紧。
    console.log('[ok] space_members 已存在，跳过创建')
    return existing
  }
  const created = await pb.collections.create({
    name: 'space_members',
    type: 'base',
    listRule: AUTH_RULE,
    viewRule: AUTH_RULE,
    createRule: AUTH_RULE,
    updateRule: AUTH_RULE,
    deleteRule: AUTH_RULE,
    fields: [
      {
        name: 'space',
        type: 'relation',
        required: true,
        collectionId: spacesId,
        cascadeDelete: true,
        maxSelect: 1,
        minSelect: 0,
      },
      {
        name: 'user',
        type: 'relation',
        required: true,
        collectionId: usersId,
        cascadeDelete: true,
        maxSelect: 1,
        minSelect: 0,
      },
      {
        name: 'invite_code',
        type: 'text',
        required: false,
      },
      {
        name: 'created',
        type: 'autodate',
        onCreate: true,
        onUpdate: false,
      },
      {
        name: 'updated',
        type: 'autodate',
        onCreate: true,
        onUpdate: true,
      },
    ],
  })
  console.log('[ok] 已创建 space_members')
  return created
}

async function patchTrips(pb, spacesId) {
  const trips = await findCollection(pb, 'trips')
  if (!trips) {
    // Why: 行程集合可能还没建，缺了它不应阻断账本和账单初始化。
    console.log('[skip] 找不到 trips 集合')
    return null
  }

  const fields = Array.isArray(trips.fields) ? [...trips.fields] : []
  const idx = fields.findIndex((field) => field.name === 'space' && field.type === 'relation')
  if (idx < 0) {
    fields.push({
      name: 'space',
      type: 'relation',
      required: false,
      collectionId: spacesId,
      cascadeDelete: true,
      maxSelect: 1,
      minSelect: 0,
    })
    console.log('[ok] 将为 trips 新增 space 字段 (cascadeDelete)')
  } else if (fields[idx].cascadeDelete !== true) {
    // Why: 字段已在但没开级联时，删账本不会带走行程。
    fields[idx] = { ...fields[idx], cascadeDelete: true }
    console.log('[ok] 将开启 trips.space.cascadeDelete')
  } else {
    console.log('[ok] trips.space 已存在且 cascadeDelete 已开启')
  }

  // Why: 字段即使没变，也要把 API 规则收成仅成员可见，旧的「任意登录用户」规则不能留着。
  const updated = await pb.collections.update(trips.id, {
    fields,
    listRule: MEMBER_RULE,
    viewRule: MEMBER_RULE,
    createRule: MEMBER_RULE,
    updateRule: MEMBER_RULE,
    deleteRule: MEMBER_RULE,
  })
  console.log('[ok] 已更新 trips API Rules 为群组成员可见')
  return updated
}

async function patchExpenses(pb, spacesId) {
  const expenses = await findCollection(pb, 'expenses')
  if (!expenses) {
    // Why: 账单是核心集合，没有它说明基础库还没初始化，继续补字段没有意义。
    throw new Error('找不到 expenses 集合，请先完成原先的 PocketBase 初始化')
  }

  const fields = Array.isArray(expenses.fields) ? [...expenses.fields] : []
  const hasSpace = fields.some((field) => field.name === 'space')
  if (!hasSpace) {
    fields.push({
      name: 'space',
      type: 'relation',
      required: false,
      collectionId: spacesId,
      cascadeDelete: true,
      maxSelect: 1,
      minSelect: 0,
    })
    console.log('[ok] 将为 expenses 新增 space 字段 (cascadeDelete)')
  } else {
    // Ensure cascade on existing field
    const idx = fields.findIndex((field) => field.name === 'space' && field.type === 'relation')
    // Why: 已有 space 字段但未级联时，解散账本会留下孤儿账单。
    if (idx >= 0 && fields[idx].cascadeDelete !== true) {
      fields[idx] = { ...fields[idx], cascadeDelete: true }
      console.log('[ok] 将开启 expenses.space.cascadeDelete')
    } else {
      console.log('[ok] expenses.space 已存在且 cascadeDelete 已开启')
    }
  }

  // Why: 账单规则和字段一起写回，避免只补了 space 却仍对全部登录用户开放。
  const updated = await pb.collections.update(expenses.id, {
    fields,
    listRule: MEMBER_RULE,
    viewRule: MEMBER_RULE,
    createRule: MEMBER_RULE,
    updateRule: MEMBER_RULE,
    deleteRule: MEMBER_RULE,
  })
  console.log('[ok] 已更新 expenses API Rules 为群组成员可见')
  return updated
}

async function main() {
  const pbUrl =
    env('PB_URL') ||
    env('VITE_POCKETBASE_URL') ||
    'http://127.0.0.1:8090'

  let email = env('ADMIN_EMAIL')
  let password = env('ADMIN_PASSWORD')

  console.log(`PocketBase: ${pbUrl}`)
  if (!email) {
    email = await ask('管理员邮箱 (ADMIN_EMAIL): ')
  } else {
    console.log(`管理员邮箱: ${email}`)
  }
  if (!password) {
    password = await ask('管理员密码 (ADMIN_PASSWORD): ', { silent: true })
  } else {
    console.log('管理员密码: (来自环境变量)')
  }

  if (!email || !password) {
    throw new Error('必须提供 ADMIN_EMAIL 和 ADMIN_PASSWORD')
  }

  const pb = new PocketBase(pbUrl)
  pb.autoCancellation(false)

  console.log('正在登录管理员…')
  await pb.collection('_superusers').authWithPassword(email, password)
  console.log('[ok] 管理员登录成功')

  const users = await findCollection(pb, 'users')
  if (!users) throw new Error('找不到 users 集合')

  const spaces = await ensureSpaces(pb)
  await ensureSpaceMembers(pb, spaces.id, users.id)
  await patchExpenses(pb, spaces.id)
  await patchTrips(pb, spaces.id)

  // Why: 成员列表要 expand user，同账本的人默认互相不可见。
  await pb.collections.update(users.id, {
    listRule: CO_MEMBER_USER_VIEW,
    viewRule: CO_MEMBER_USER_VIEW,
  })
  console.log('[ok] 已更新 users 可见规则（同组成员可 expand）')

  console.log('\n全部完成。可以继续做第二步前端改造。')
}

main().catch((error) => {
  const detail =
    error?.response ||
    error?.data ||
    (error instanceof Error ? error.message : error)
  console.error('\n失败:', detail)
  process.exit(1)
})
