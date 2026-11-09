/**
 * @file 跨账本统计验收用测试数据
 * @description
 *   npm run seed:data   — 确保测试账号 + 3 本「测试-」账本 + 近半年随机账单
 *   npm run seed:clear  — 删除全部「测试」前缀账本及其账单/行程/成员
 *
 * 环境变量：
 *   PB_URL / VITE_POCKETBASE_URL  默认 http://120.77.250.125/pb（Dev）
 *   SEED_EMAIL / SEED_PASSWORD    默认 test@tripledger.local / 12345678
 */
import PocketBase from 'pocketbase'

const PB_URL = (
  process.env.PB_URL ||
  process.env.VITE_POCKETBASE_URL ||
  'http://120.77.250.125/pb'
).replace(/\/+$/, '')

const SEED_EMAIL = (process.env.SEED_EMAIL || 'test@tripledger.local').trim()
const SEED_PASSWORD = process.env.SEED_PASSWORD || '12345678'
/** 可选超管：配置后自动把种子用户标为已验证 */
const ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL ||
  process.env.PB_ADMIN_EMAIL ||
  ''
).trim()
const ADMIN_PASSWORD =
  process.env.ADMIN_PASSWORD || process.env.PB_ADMIN_PASS || ''
const TEST_PREFIX = '测试'
const SPACE_NAMES = ['测试-环球旅行', '测试-日常开销', '测试-家庭账本']

const CATEGORIES = ['交通', '住宿', '餐饮', '门票', '购物', '其他']
const CURRENCIES = ['CNY', 'JPY', 'USD']
const PAYMENTS = ['现金', '微信', '支付宝', '银行卡']
const NOTE_POOL = [
  '测试消费-餐饮',
  '测试打车',
  '测试住宿',
  '测试门票',
  '测试购物',
  '测试交通',
  '测试杂项',
  '测试咖啡',
  '测试午餐',
  '测试机票',
]

const clearOnly = process.argv.includes('--clear')

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function pick(list) {
  return list[randInt(0, list.length - 1)]
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

/** 过去 6 个自然月内的随机 YYYY-MM-DD */
function randomDateInLastMonths(months = 6) {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1)
  const end = now
  const t = start.getTime() + Math.random() * (end.getTime() - start.getTime())
  const d = new Date(t)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

function randomTime() {
  return `${pad2(randInt(8, 22))}:${pad2(randInt(0, 59))}`
}

/**
 * @description 用超管把种子用户标为 verified，避免 App 登录被邮箱验证拦住
 */
async function markSeedUserVerified(userId) {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !userId) {
    console.warn(
      '[warn] 未配置 ADMIN_EMAIL/ADMIN_PASSWORD，无法自动验证邮箱；App 可能要求先验证',
    )
    return false
  }
  const admin = new PocketBase(PB_URL)
  admin.autoCancellation(false)
  await admin.collection('_superusers').authWithPassword(ADMIN_EMAIL, ADMIN_PASSWORD)
  await admin.collection('users').update(userId, { verified: true })
  console.log(`[ok] 已超管标记邮箱验证：${SEED_EMAIL}`)
  return true
}

async function ensureSeedUser() {
  try {
    await pb.collection('users').authWithPassword(SEED_EMAIL, SEED_PASSWORD)
    console.log(`[ok] 已登录 ${SEED_EMAIL}`)
  } catch {
    try {
      await pb.collection('users').create({
        email: SEED_EMAIL,
        password: SEED_PASSWORD,
        passwordConfirm: SEED_PASSWORD,
        name: '测试账号',
      })
      console.log(`[ok] 已注册 ${SEED_EMAIL}`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!/already|exists|unique|registered/i.test(msg)) {
        console.warn(`[warn] 注册返回：${msg}，尝试登录…`)
      }
    }
    await pb.collection('users').authWithPassword(SEED_EMAIL, SEED_PASSWORD)
    console.log(`[ok] 已登录 ${SEED_EMAIL}`)
  }

  const userId = String(pb.authStore.record?.id ?? '')
  const verified = Boolean(pb.authStore.record?.verified)
  if (!verified) {
    pb.authStore.clear()
    await markSeedUserVerified(userId)
    await pb.collection('users').authWithPassword(SEED_EMAIL, SEED_PASSWORD)
  } else {
    console.log(`[ok] 邮箱已验证：${SEED_EMAIL}`)
  }
  return pb.authStore.record
}

async function listOwnedTestSpaces(userId) {
  const members = await pb.collection('space_members').getFullList({
    filter: `user = "${userId}"`,
    expand: 'space',
    batch: 100,
  })
  const out = []
  for (const row of members) {
    const space = row.expand?.space
    if (!space) continue
    const name = String(space.name ?? '')
    if (!name.startsWith(TEST_PREFIX)) continue
    out.push({
      id: String(space.id),
      name,
      memberId: String(row.id),
      ownerId: String(space.owner ?? ''),
    })
  }
  return out
}

async function ensureTestSpaces(userId) {
  const existing = await listOwnedTestSpaces(userId)
  const byName = new Map(existing.map((s) => [s.name, s]))
  const spaces = []

  for (const name of SPACE_NAMES) {
    const hit = byName.get(name)
    if (hit) {
      spaces.push(hit)
      console.log(`[skip] 账本已存在：${name} (${hit.id})`)
      continue
    }
    const space = await pb.collection('spaces').create({
      name,
      owner: userId,
    })
    await pb.collection('space_members').create({
      space: space.id,
      user: userId,
    })
    const created = {
      id: String(space.id),
      name,
      memberId: '',
      ownerId: userId,
    }
    spaces.push(created)
    console.log(`[ok] 已创建账本：${name} (${created.id})`)
  }
  return spaces
}

async function deleteRecordsBySpace(collection, spaceId) {
  const rows = await pb.collection(collection).getFullList({
    filter: `space = "${spaceId}"`,
    fields: 'id',
    batch: 200,
  })
  let n = 0
  for (const row of rows) {
    await pb.collection(collection).delete(row.id)
    n += 1
  }
  return n
}

async function wipeSpaceContents(spaceId) {
  const expenses = await deleteRecordsBySpace('expenses', spaceId)
  let trips = 0
  try {
    trips = await deleteRecordsBySpace('trips', spaceId)
  } catch {
    trips = 0
  }
  return { expenses, trips }
}

async function clearAllTestSpaces(userId) {
  const spaces = await listOwnedTestSpaces(userId)
  if (spaces.length === 0) {
    console.log('[ok] 没有「测试」前缀账本，无需清理')
    return { spaces: 0, expenses: 0, trips: 0 }
  }

  let expenseCount = 0
  let tripCount = 0
  for (const space of spaces) {
    const wiped = await wipeSpaceContents(space.id)
    expenseCount += wiped.expenses
    tripCount += wiped.trips
    // 先尽量清成员，再删账本（级联兜底）
    try {
      const members = await pb.collection('space_members').getFullList({
        filter: `space = "${space.id}"`,
        fields: 'id',
        batch: 100,
      })
      for (const m of members) {
        await pb.collection('space_members').delete(m.id)
      }
    } catch {
      // ignore
    }
    await pb.collection('spaces').delete(space.id)
    console.log(`[ok] 已删除账本：${space.name}`)
  }
  return { spaces: spaces.length, expenses: expenseCount, trips: tripCount }
}

async function seedExpenses(spaces, userId) {
  let total = 0
  const perSpace = []

  for (const space of spaces) {
    // 先清空该测试账本旧账单，保证每次 seed 可复现验收
    const wiped = await wipeSpaceContents(space.id)
    if (wiped.expenses > 0 || wiped.trips > 0) {
      console.log(
        `[ok] 清空 ${space.name} 旧数据：账单 ${wiped.expenses} / 行程 ${wiped.trips}`,
      )
    }

    const count = randInt(50, 100)
    for (let i = 0; i < count; i += 1) {
      const category = pick(CATEGORIES)
      const note = pick(NOTE_POOL)
      await pb.collection('expenses').create({
        date: randomDateInLastMonths(6),
        time: randomTime(),
        location: '',
        tripName: '测试行程',
        category,
        item: note,
        amount: randInt(10, 5000),
        currency: pick(CURRENCIES),
        paymentMethod: pick(PAYMENTS),
        receipt: '',
        note,
        space: space.id,
        createdBy: userId,
        metadata: null,
      })
    }
    perSpace.push({ name: space.name, count })
    total += count
    console.log(`[ok] ${space.name} 写入 ${count} 条账单`)
  }

  return { total, perSpace }
}

async function main() {
  console.log(`[info] PB = ${PB_URL}`)
  console.log(`[info] 模式 = ${clearOnly ? 'clear' : 'seed'}`)

  const user = await ensureSeedUser()
  const userId = String(user?.id ?? '')
  if (!userId) {
    console.error('[fail] 无法取得用户 id')
    process.exit(1)
  }

  if (clearOnly) {
    const result = await clearAllTestSpaces(userId)
    console.log(
      `[done] 已清理账本 ${result.spaces} 本，账单 ${result.expenses} 条，行程 ${result.trips} 条`,
    )
    return
  }

  const spaces = await ensureTestSpaces(userId)
  const seeded = await seedExpenses(spaces, userId)
  console.log('[done] 跨账本测试数据已就绪')
  console.log(`  账号：${SEED_EMAIL} / ${SEED_PASSWORD}`)
  console.log(`  账本：${spaces.map((s) => s.name).join('、')}`)
  for (const row of seeded.perSpace) {
    console.log(`  - ${row.name}: ${row.count} 条`)
  }
  console.log(`  合计账单：${seeded.total} 条`)
  console.log('  提示：手机请用上述测试账号登录后，打开「全局数据统计」验收')
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err)
  const detail =
    err && typeof err === 'object' && 'response' in err
      ? JSON.stringify(err.response)
      : ''
  console.error('[fail]', msg, detail)
  process.exit(1)
})
