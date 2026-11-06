/**
 * @deprecated Schema 已收编到 pb_migrations/。请勿再对生产库执行本脚本。
 * 新变更请新增官方迁移文件；数据回填类运维见 scripts/README.md。
 */
/**
 * 用途：把 spaces 的 updateRule / deleteRule 收成仅当前 owner。不回填 owner，不改其他集合。
 *
 * 前置环境变量：ADMIN_EMAIL、ADMIN_PASSWORD（必填，不读取 PB_ADMIN_*）
 *   PB_URL 或 VITE_POCKETBASE_URL（默认 http://127.0.0.1:8090）
 *
 * 危险操作：立即收紧账本的更新和删除。owner 仍为空的账本会变得无人可改、可删。
 *
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/patch-spaces-owner-rules.mjs
 */
import PocketBase from 'pocketbase'

const email = process.env.ADMIN_EMAIL || ''
const password = process.env.ADMIN_PASSWORD || ''
if (!email || !password) {
  // Why: 只认 ADMIN_EMAIL / ADMIN_PASSWORD，缺了就停，避免改错库。
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD')
  process.exit(1)
}

const pb = new PocketBase(
  process.env.PB_URL || process.env.VITE_POCKETBASE_URL || 'http://127.0.0.1:8090',
)
pb.autoCancellation(false)
await pb.collection('_superusers').authWithPassword(email, password)

// Why: 更新和删除用同一条规则，避免只锁删除、成员仍能改账本。
const OWNER_RULE = '@request.auth.id = owner'
const spaces = await pb.collections.getOne('spaces')
await pb.collections.update(spaces.id, {
  updateRule: OWNER_RULE,
  deleteRule: OWNER_RULE,
})
const verify = await pb.collections.getOne('spaces')
console.log('[ok] spaces.updateRule =', JSON.stringify(verify.updateRule))
console.log('[ok] spaces.deleteRule =', JSON.stringify(verify.deleteRule))
