/**
 * @file 日常账本 · 多年高密度测试数据
 * @description
 *   node scripts/seed-daily-years.js
 *   node scripts/seed-daily-years.js --years=5
 *
 * 为测试账号「测试-日常开销」写入近 N 年（默认 5）几乎每天多笔收支，
 * 方便压测「整年 / 多年」统计 Tab 与服务端聚合。
 *
 * 环境变量：
 *   PB_URL            默认 http://120.77.250.125/pb
 *   SEED_EMAIL        默认 test@tripledger.local
 *   SEED_PASSWORD     默认 12345678
 *   ADMIN_EMAIL / ADMIN_PASSWORD  可选，用于标记邮箱已验证
 *   SEED_CONCURRENCY  并发创建数，默认 8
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
const CONCURRENCY = Math.max(
  1,
  Number(process.env.SEED_CONCURRENCY || 8) || 8,
)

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

function parseYears() {
  const arg = process.argv.find((a) => a.startsWith('--years='))
  if (arg) {
    const n = Number(arg.slice('--years='.length))
    if (Number.isFinite(n) && n >= 1 && n <= 10) return Math.floor(n)
  }
  const env = Number(process.env.SEED_YEARS || 5)
  if (Number.isFinite(env) && env >= 1 && env <= 10) return Math.floor(env)
  return 5
}

/**
 * @description 从当前月往前推 months-1 个月，得到 {year, month} 列表（旧→新）
 */
function listMonthsBack(months) {
  const now = new Date()
  const out = []
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    out.push({ year: d.getFullYear(), month: d.getMonth() + 1 })
  }
  return out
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
    // ignore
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

/** @description 清空该日常账本全部账单，避免多年种子叠加翻倍 */
async function clearSpaceExpenses(spaceId) {
  let total = 0
  for (;;) {
    const rows = await pb.collection('expenses').getList(1, 200, {
      filter: `space = "${spaceId}"`,
      fields: 'id',
    })
    if (rows.items.length === 0) break
    await runPool(
      rows.items.map((row) => () => pb.collection('expenses').delete(row.id)),
      CONCURRENCY,
    )
    total += rows.items.length
    process.stdout.write(`\r[info] 已清空旧账单 ${total} 条…`)
  }
  if (total > 0) console.log(`\n[ok] 已清空旧账单合计 ${total} 条`)
  else console.log('[ok] 账本无旧账单，跳过清空')
}

/**
 * @description 简易并发池：tasks 为返回 Promise 的函数
 */
async function runPool(tasks, limit) {
  let i = 0
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (i < tasks.length) {
      const idx = i
      i += 1
      await tasks[idx]()
    }
  })
  await Promise.all(workers)
}

function buildDayPayloads({
  spaceId,
  userId,
  tripName,
  year,
  month,
  day,
}) {
  const isoDate = `${year}-${pad2(month)}-${pad2(day)}`
  const payloads = []

  const expenseTimes = randInt(3, 6)
  for (let i = 0; i < expenseTimes; i += 1) {
    const big = Math.random() < 0.08
    const pool = big
      ? EXPENSE_POOL.filter(
          (row) => row.category === '购物' || row.category === '住宿',
        )
      : EXPENSE_POOL
    const kind = pick(pool.length > 0 ? pool : EXPENSE_POOL)
    payloads.push({
      date: isoDate,
      time: `${pad2(randInt(7, 22))}:${pad2(randInt(0, 59))}`,
      location: pick(['家附近', '公司', '商场', '地铁站', '']),
      tripName,
      category: kind.category,
      item: pick(kind.items),
      amount: big ? randAmount(1000, 2200) : randAmount(kind.min, kind.max),
      currency: 'CNY',
      paymentMethod: pick(PAYMENTS),
      receipt: '',
      note: '多年日常种子',
      space: spaceId,
      createdBy: userId,
      transactionType: 'expense',
      metadata: null,
    })
  }

  const incomeToday = day === 1 || day === 15 || Math.random() < 0.22
  if (incomeToday) {
    const kinds =
      day === 1
        ? [INCOME_POOL[0], pick(INCOME_POOL.slice(1))]
        : day === 15
          ? [pick(INCOME_POOL.slice(0, 3))]
          : [pick(INCOME_POOL.slice(2))]
    for (const kind of kinds) {
      payloads.push({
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
        note: '多年收入种子',
        space: spaceId,
        createdBy: userId,
        transactionType: 'income',
        metadata: null,
      })
    }
  }

  return payloads
}

async function seedDenseMonth({
  spaceId,
  userId,
  tripName,
  year,
  month,
  fillToEnd,
}) {
  const dim = daysInMonth(year, month)
  const now = new Date()
  const maxDay = fillToEnd
    ? dim
    : year === now.getFullYear() && month === now.getMonth() + 1
      ? Math.min(dim, now.getDate())
      : dim

  const payloads = []
  for (let day = 1; day <= maxDay; day += 1) {
    payloads.push(
      ...buildDayPayloads({
        spaceId,
        userId,
        tripName,
        year,
        month,
        day,
      }),
    )
  }

  let expenseCount = 0
  let incomeCount = 0
  for (const row of payloads) {
    if (row.transactionType === 'income') incomeCount += 1
    else expenseCount += 1
  }

  await runPool(
    payloads.map(
      (payload) => () => pb.collection('expenses').create(payload),
    ),
    CONCURRENCY,
  )

  console.log(
    `[ok] ${tripName} 写入支出 ${expenseCount} + 收入 ${incomeCount} = ${payloads.length} 条（${maxDay} 天）`,
  )
  return payloads.length
}

async function main() {
  const years = parseYears()
  const monthCount = years * 12
  console.log(`[info] PB = ${PB_URL}`)
  console.log(`[info] 目标：近 ${years} 年（${monthCount} 个月）高密度日常数据`)
  console.log(`[info] 并发 = ${CONCURRENCY}`)

  const user = await ensureUser()
  const userId = String(user?.id ?? '')
  if (!userId) {
    console.error('[fail] 无用户 id')
    process.exit(1)
  }

  const space = await ensureDailySpace(userId)
  await clearSpaceExpenses(space.id)

  const months = listMonthsBack(monthCount)
  let total = 0
  const started = Date.now()

  for (let i = 0; i < months.length; i += 1) {
    const { year, month } = months[i]
    const tripName = monthLabel(year, month)
    const isCurrent =
      year === new Date().getFullYear() && month === new Date().getMonth() + 1
    await ensureTrip(space.id, tripName)
    const n = await seedDenseMonth({
      spaceId: space.id,
      userId,
      tripName,
      year,
      month,
      fillToEnd: !isCurrent,
    })
    total += n
    const elapsed = ((Date.now() - started) / 1000).toFixed(1)
    console.log(
      `[progress] ${i + 1}/${months.length} 月完成 · 累计 ${total} 条 · ${elapsed}s`,
    )
  }

  const sec = ((Date.now() - started) / 1000).toFixed(1)
  console.log('[done] 多年日常测试数据已就绪')
  console.log(`  账号：${SEED_EMAIL} / ${SEED_PASSWORD}`)
  console.log(`  账本：${SPACE_NAME}（daily）`)
  console.log(`  区间：${months[0].year}-${pad2(months[0].month)} → ${months.at(-1).year}-${pad2(months.at(-1).month)}`)
  console.log(`  合计账单：${total} 条 · 耗时 ${sec}s`)
  console.log('  请用测试账号打开日常账本 → 统计 → 整年 / 切换月份验收')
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
