/**
 * @file 日常账本 · 整月按天测试数据
 * @description
 *   node scripts/seed-daily-insight.js
 *
 * 为测试账号「测试-日常开销」写入本月（及上月）几乎每天都有的支出/收入，
 * 方便验收日历热力图与汇总构成。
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

const EXPENSE_POOL = [
  { category: '餐饮', items: ['早餐', '午餐', '晚餐', '夜宵', '咖啡', '奶茶'], min: 12, max: 96 },
  { category: '交通', items: ['公交', '地铁', '打车', '共享单车'], min: 2, max: 68 },
  { category: '购物', items: ['超市', '日用品', '零食', '快递'], min: 18, max: 320 },
  { category: '住宿', items: ['酒店', '民宿'], min: 180, max: 680 },
  { category: '门票', items: ['电影票', '展览', '景点'], min: 35, max: 198 },
  { category: '其他', items: ['杂项', '话费', '会员'], min: 8, max: 128 },
]

const INCOME_POOL = [
  { category: '工资', items: ['月薪'], min: 8000, max: 12000 },
  { category: '奖金', items: ['绩效', '项目奖'], min: 500, max: 3000 },
  { category: '红包', items: ['微信红包', '转账'], min: 20, max: 200 },
  { category: '理财', items: ['基金收益', '利息'], min: 15, max: 260 },
  { category: '退款', items: ['购物退款', '车票退款'], min: 30, max: 180 },
]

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

function randAmount(min, max) {
  const cents = randInt(min * 100, max * 100)
  return Math.round(cents) / 100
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

async function ensureDailySpace(userId) {
  const members = await pb.collection('space_members').getFullList({
    filter: `user = "${userId}"`,
    expand: 'space',
    batch: 100,
  })
  for (const row of members) {
    const space = row.expand?.space
    if (space && String(space.name) === SPACE_NAME) {
      const id = String(space.id)
      if (String(space.spaceType || '') !== 'daily') {
        try {
          await pb.collection('spaces').update(id, { spaceType: 'daily' })
          console.log(`[ok] 已标记账本为日常：${SPACE_NAME}`)
        } catch (err) {
          console.warn(
            `[warn] 更新 spaceType 失败：${err instanceof Error ? err.message : err}`,
          )
        }
      } else {
        console.log(`[skip] 账本已存在：${SPACE_NAME}`)
      }
      return { id, name: SPACE_NAME }
    }
  }
  const space = await pb.collection('spaces').create({
    name: SPACE_NAME,
    owner: userId,
    spaceType: 'daily',
  })
  await pb.collection('space_members').create({
    space: space.id,
    user: userId,
  })
  console.log(`[ok] 已创建日常账本：${SPACE_NAME}`)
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
    // trips 集合或字段差异时跳过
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

async function createExpense(payload) {
  await pb.collection('expenses').create(payload)
}

/**
 * @description 按天灌数据：几乎每天都有支出，部分天多笔；穿插收入
 */
async function seedDenseMonth({
  spaceId,
  userId,
  tripName,
  year,
  month,
  /** 本月是否灌满到月末（上月）；本月则到今天 */
  fillToEnd,
}) {
  const dim = daysInMonth(year, month)
  const now = new Date()
  const maxDay = fillToEnd
    ? dim
    : year === now.getFullYear() && month === now.getMonth() + 1
      ? Math.min(dim, now.getDate())
      : dim

  let expenseCount = 0
  let incomeCount = 0

  for (let day = 1; day <= maxDay; day += 1) {
    const isoDate = `${year}-${pad2(month)}-${pad2(day)}`

    // 每天 3~6 笔支出，保证热力图每天有色、层次更丰富
    const expenseTimes = randInt(3, 6)
    for (let i = 0; i < expenseTimes; i += 1) {
      // 约 8% 概率出一笔大额（>1000）方便测深色格子
      const big = Math.random() < 0.08
      const pool = big
        ? EXPENSE_POOL.filter((row) => row.category === '购物' || row.category === '住宿')
        : EXPENSE_POOL
      const kind = pick(pool.length > 0 ? pool : EXPENSE_POOL)
      const amount = big
        ? randAmount(1000, 2200)
        : randAmount(kind.min, kind.max)
      await createExpense({
        date: isoDate,
        time: `${pad2(randInt(7, 22))}:${pad2(randInt(0, 59))}`,
        location: pick(['家附近', '公司', '商场', '地铁站', '']),
        tripName,
        category: kind.category,
        item: pick(kind.items),
        amount,
        currency: 'CNY',
        paymentMethod: pick(PAYMENTS),
        receipt: '',
        note: '日常热力图种子',
        space: spaceId,
        createdBy: userId,
        transactionType: 'expense',
        metadata: null,
      })
      expenseCount += 1
    }

    // 1 / 15 号必有收入；其余约 22% 有小额收入，方便测构成与结余
    const incomeToday =
      day === 1 || day === 15 || Math.random() < 0.22
    if (incomeToday) {
      const kinds =
        day === 1
          ? [INCOME_POOL[0], pick(INCOME_POOL.slice(1))]
          : day === 15
            ? [pick(INCOME_POOL.slice(0, 3))]
            : [pick(INCOME_POOL.slice(2))]
      for (const kind of kinds) {
        await createExpense({
          date: isoDate,
          time: `${pad2(randInt(9, 18))}:${pad2(randInt(0, 59))}`,
          location: '',
          tripName,
          category: kind.category,
          item: pick(kind.items),
          amount: randAmount(kind.min, kind.max),
          currency: 'CNY',
          paymentMethod: pick(['微信', '支付宝', '银行卡']),
          receipt: '',
          note: '日常收入种子',
          space: spaceId,
          createdBy: userId,
          transactionType: 'income',
          metadata: null,
        })
        incomeCount += 1
      }
    }
  }

  console.log(
    `[ok] ${tripName} 写入支出 ${expenseCount} 条、收入 ${incomeCount} 条（覆盖 ${maxDay} 天）`,
  )
}

async function main() {
  console.log(`[info] PB = ${PB_URL}`)
  const user = await ensureUser()
  const userId = String(user?.id ?? '')
  if (!userId) {
    console.error('[fail] 无用户 id')
    process.exit(1)
  }

  const space = await ensureDailySpace(userId)
  const now = new Date()
  const cur = { year: now.getFullYear(), month: now.getMonth() + 1 }
  const prev = shiftMonth(cur.year, cur.month, -1)
  const thisTrip = monthLabel(cur.year, cur.month)
  const prevTrip = monthLabel(prev.year, prev.month)

  await ensureTrip(space.id, thisTrip)
  await ensureTrip(space.id, prevTrip)
  await clearTripExpenses(space.id, [thisTrip, prevTrip])

  await seedDenseMonth({
    spaceId: space.id,
    userId,
    tripName: thisTrip,
    year: cur.year,
    month: cur.month,
    fillToEnd: false,
  })
  await seedDenseMonth({
    spaceId: space.id,
    userId,
    tripName: prevTrip,
    year: prev.year,
    month: prev.month,
    fillToEnd: true,
  })

  console.log('[done] 日常账本整月测试数据已就绪')
  console.log(`  账号：${SEED_EMAIL} / ${SEED_PASSWORD}`)
  console.log(`  账本：${SPACE_NAME}（daily）`)
  console.log(`  行程：${thisTrip} 、 ${prevTrip}`)
  console.log('  请打开足迹 → 本月日常，看日历热力图与汇总构成')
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
