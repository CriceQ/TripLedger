/**
 * PocketBase 群组（Space）结构初始化
 *
 * 用法：
 *   set ADMIN_EMAIL=你的管理员邮箱
 *   set ADMIN_PASSWORD=你的管理员密码
 *   node scripts/setup-pb.cjs
 *
 * 也可设置 PB_URL（默认读 VITE_POCKETBASE_URL，再退回 http://127.0.0.1:8090）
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

async function patchExpenses(pb, spacesId) {
  const expenses = await findCollection(pb, 'expenses')
  if (!expenses) {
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
    if (idx >= 0 && fields[idx].cascadeDelete !== true) {
      fields[idx] = { ...fields[idx], cascadeDelete: true }
      console.log('[ok] 将开启 expenses.space.cascadeDelete')
    } else {
      console.log('[ok] expenses.space 已存在且 cascadeDelete 已开启')
    }
  }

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
