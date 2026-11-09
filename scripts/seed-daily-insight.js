/**
 * @file 日常月度小结验收数据（本月 + 上月「××月日常」）
 * @description
 *   node scripts/seed-daily-insight.js
 *
 * 环境变量：
 *   PB_URL            默认 http://120.77.250.125/pb
 *   SEED_EMAIL        默认 test@tripledger.local
 *   SEED_PASSWORD     默认 12345678
 *   ADMIN_EMAIL / ADMIN_PASSWORD  可选，用于标记邮箱已验证
 */
import PocketBase from 'pocketbase'

const PB_URL = (
  process.env.PB_URL ||
  process.env.VITE_POCKETBASE_URL ||
  'http://120.77.250.125/pb'
).replace(/\/+$/, '')

const SEED_EMAIL = (process.env.SEED_EMAIL || 'test@tripledger.local').trim()
const SEED_PASSWORD = process.env.SEED_PASSWORD || '12345678'
const ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL ||
  process.env.PB_ADMIN_EMAIL ||
  ''
).trim()
const ADMIN_PASSWORD =
  process.env.ADMIN_PASSWORD || process.env.PB_ADMIN_PASS || ''

const SPACE_NAME = '测试-日常开销'
const PAYMENTS = ['微信', '支付宝', '现金', '银行卡']

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)

function pad2(n) {
  return String(n).padStart(2, '0')
}

function monthLabel(year, month) {
  return `${year}年${month}月日常`
}

function shiftMonth(year, month, delta) {
  const d = new Date(year, month - 1 + delta, 1)
  return { year: d.getFullYear(), month: d.getMonth() + 1 }
}

function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate()
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)]
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

async function markVerified(userId) {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !userId) return false
  const admin = new PocketBase(PB_URL)
  admin.autoCancellation(false)
  await admin.collection('_superusers').authWithPassword(ADMIN_EMAIL, ADMIN_PASSWORD)
  await admin.collection('users').update(userId, { verified: true })
  console.log(`[ok] 已超管验证：${SEED_EMAIL}`)
  return true
}

async function ensureUser() {
  try {
    await pb.collection('users').authWithPassword(SEED_EMAIL, SEED_PASSWORD)
  } catch {
    try {
      await pb.collection('users').create({
        email: SEED_EMAIL,
        password: SEED_PASSWORD,
        passwordConfirm: SEED_PASSWORD,
        name: '测试账号',
      })
    } catch {
      // 可能已存在
    }
    await pb.collection('users').authWithPassword(SEED_EMAIL, SEED_PASSWORD)
  }
  const userId = String(pb.authStore.record?.id ?? '')
  if (!pb.authStore.record?.verified) {
    pb.authStore.clear()
    await markVerified(userId)
    await pb.collection('users').authWithPassword(SEED_EMAIL, SEED_PASSWORD)
  }
  console.log(`[ok] 已登录 ${SEED_EMAIL}`)
  return pb.authStore.record
}

async function ensureSpace(userId) {
  const members = await pb.collection('space_members').getFullList({
    filter: `user = "${userId}"`,
    expand: 'space',
    batch: 100,
  })
  for (const row of members) {
    const space = row.expand?.space
    if (space && String(space.name) === SPACE_NAME) {
      console.log(`[skip] 账本已存在：${SPACE_NAME}`)
      return { id: String(space.id), name: SPACE_NAME }
    }
  }
  const space = await pb.collection('spaces').create({
    name: SPACE_NAME,
    owner: userId,
  })
  await pb.collection('space_members').create({
    space: space.id,
    user: userId,
  })
  console.log(`[ok] 已创建账本：${SPACE_NAME}`)
  return { id: String(space.id), name: SPACE_NAME }
}

async function ensureTrip(spaceId, tripName) {
  try {
    const existing = await pb.collection('trips').getFullList({
      filter: `space = "${spaceId}" && name = "${tripName.replace(/"/g, '\\"')}"`,
      batch: 5,
    })
    if (existing.length > 0) return existing[0]
  } catch {
    // trips 集合或字段差异时跳过，账单仍可按 tripName 展示
  }
  try {
    return await pb.collection('trips').create({
      name: tripName,
      space: spaceId,
    })
  } catch (err) {
    console.warn(
      `[warn] 创建行程失败（可忽略）：${err instanceof Error ? err.message : err}`,
    )
    return null
  }
}

async function clearTripExpenses(spaceId, tripNames) {
  const filter = tripNames
    .map((name) => `tripName = "${name.replace(/"/g, '\\"')}"`)
    .join(' || ')
  const rows = await pb.collection('expenses').getFullList({
    filter: `space = "${spaceId}" && (${filter})`,
    fields: 'id',
    batch: 200,
  })
  for (const row of rows) {
    await pb.collection('expenses').delete(row.id)
  }
  if (rows.length > 0) {
    console.log(`[ok] 已清空旧日常账单 ${rows.length} 条`)
  }
}

/**
 * @description 写入一批账单；weights 控制分类倾向（餐饮偏高便于小结展示）
 */
async function seedMonthExpenses({
  spaceId,
  userId,
  tripName,
  year,
  month,
  count,
  weights,
}) {
  const dim = daysInMonth(year, month)
  const now = new Date()
  const isCurrent =
    year === now.getFullYear() && month === now.getMonth() + 1
  const maxDay = isCurrent ? Math.min(dim, now.getDate()) : dim

  const pool = []
  for (const [category, weight] of Object.entries(weights)) {
    for (let i = 0; i < weight; i += 1) pool.push(category)
  }

  for (let i = 0; i < count; i += 1) {
    const category = pick(pool)
    const day = randInt(1, Math.max(1, maxDay))
    const amount =
      category === '餐饮'
        ? randInt(18, 88)
        : category === '交通'
          ? randInt(8, 45)
          : category === '购物'
            ? randInt(30, 260)
            : randInt(20, 150)
    const item =
      category === '餐饮'
        ? pick(['早餐', '午餐', '晚餐', '夜宵', '咖啡'])
        : category === '交通'
          ? pick(['公交', '打车', '地铁'])
          : category === '购物'
            ? pick(['超市', '日用品', '零食'])
            : pick(['杂项', '快递', '其他'])

    await pb.collection('expenses').create({
      date: `${year}-${pad2(month)}-${pad2(day)}`,
      time: `${pad2(randInt(8, 21))}:${pad2(randInt(0, 59))}`,
      location: '',
      tripName,
      category,
      item,
      amount,
      currency: 'CNY',
      paymentMethod: pick(PAYMENTS),
      receipt: '',
      note: '月度小结种子',
      space: spaceId,
      createdBy: userId,
      metadata: null,
    })
  }
  console.log(`[ok] ${tripName} 写入 ${count} 条`)
}

async function main() {
  console.log(`[info] PB = ${PB_URL}`)
  const user = await ensureUser()
  const userId = String(user?.id ?? '')
  if (!userId) {
    console.error('[fail] 无用户 id')
    process.exit(1)
  }

  const space = await ensureSpace(userId)
  const now = new Date()
  const cur = { year: now.getFullYear(), month: now.getMonth() + 1 }
  const prev = shiftMonth(cur.year, cur.month, -1)
  const thisTrip = monthLabel(cur.year, cur.month)
  const prevTrip = monthLabel(prev.year, prev.month)

  await ensureTrip(space.id, thisTrip)
  await ensureTrip(space.id, prevTrip)
  await clearTripExpenses(space.id, [thisTrip, prevTrip])

  // 本月：餐饮明显偏高；上月总量略高，方便看出「比上月减少」
  await seedMonthExpenses({
    spaceId: space.id,
    userId,
    tripName: thisTrip,
    year: cur.year,
    month: cur.month,
    count: 28,
    weights: { 餐饮: 12, 交通: 5, 购物: 4, 其他: 3, 住宿: 1 },
  })
  await seedMonthExpenses({
    spaceId: space.id,
    userId,
    tripName: prevTrip,
    year: prev.year,
    month: prev.month,
    count: 36,
    weights: { 餐饮: 10, 交通: 6, 购物: 8, 其他: 5, 住宿: 2 },
  })

  console.log('[done] 日常月度小结测试数据已就绪')
  console.log(`  账号：${SEED_EMAIL} / ${SEED_PASSWORD}`)
  console.log(`  账本：${SPACE_NAME}`)
  console.log(`  行程：${thisTrip} 、 ${prevTrip}`)
  console.log('  请打开足迹 → 点进本月日常，看汇总卡底部小结文案')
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
