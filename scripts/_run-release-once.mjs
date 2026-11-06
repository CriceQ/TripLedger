/**
 * 一次性发版入口：用 Node 直接传 JSON 公告，避免 PowerShell 拆坏参数。
 * 用完即删，勿提交。
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { unlinkSync } from 'node:fs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
process.env.RELEASE_BUMP = 'patch'

const notes = JSON.stringify([
  '重点更新：\n- 「关于拾旅」弹窗：版本、检查更新、开源仓库与开发者署名收拢一处',
  '体验优化：\n- 设置页去掉底部散乱署名与重复版本号，系统卡仅保留「关于拾旅」入口',
])

const result = spawnSync(process.execPath, [join(root, 'scripts/release.js'), notes], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
  shell: false,
})

try {
  unlinkSync(fileURLToPath(import.meta.url))
} catch {
  // ignore
}

process.exit(result.status ?? 1)
