/**
 * 用途：按给定 semver 构建 dist、打 zip、上传到更新目录并刷新 latest.json。
 *
 * 前置环境变量：
 *   SHILV_PUBLIC_HOST（默认 120.77.250.125）、SHILV_PUBLIC_PROTOCOL（默认 http）
 *   USERPROFILE 或 HOME（用来定位 ~/.ssh/id_ed25519）
 *   参数：node scripts/publish-ota.mjs <semver>，或 npm run ota -- <semver>
 *
 * 危险操作：会改写本仓库 package.json 的 version，并用 scp 覆盖服务器
 * /var/www/shilv-updates/ 下的 zip 与 latest.json。上传目标写死为 root@120.77.250.125。
 * 客户端会按 latest.json 拉包，传错版本等于发布一次生产热更新。
 *
 *   node scripts/publish-ota.mjs 1.0.1
 *   npm run ota -- 1.0.1
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const host = '120.77.250.125' // SSH / upload target
// Public zip URL: keep HTTP IP while mobile TLS to domain:443 is reset by peer.
const publicHost = process.env.SHILV_PUBLIC_HOST || '120.77.250.125'
const publicProtocol = process.env.SHILV_PUBLIC_PROTOCOL || 'http'
const sshKey = join(process.env.USERPROFILE || process.env.HOME || '', '.ssh', 'id_ed25519')
const version = (process.argv[2] || '').trim().replace(/^v/i, '')

// Why: 包名和 latest.json 都依赖严格 semver，脏版本会让客户端无法比较。
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('Usage: node scripts/publish-ota.mjs <semver>   e.g. 1.0.1')
  process.exit(1)
}

function run(command, args, opts = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    ...opts,
  })
  if (result.status !== 0) process.exit(result.status || 1)
}

const pkgPath = join(root, 'package.json')
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
// Why: 构建产物里的版本必须和本次发布参数一致，否则客户端仍看到旧版本号。
if (pkg.version !== version) {
  pkg.version = version
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
  console.log(`> package.json version -> ${version}`)
}

console.log('> npm run build')
run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { shell: true })

const distDir = join(root, 'dist')
// Why: 构建失败时 dist 可能是空的，继续上传会把线上更新包打坏。
if (!existsSync(join(distDir, 'index.html'))) {
  console.error('dist/index.html missing after build')
  process.exit(1)
}

const workDir = join(tmpdir(), `shilv-ota-${version}`)
const zipName = `shilv-${version}.zip`
const zipPath = join(workDir, zipName)
rmSync(workDir, { recursive: true, force: true })
mkdirSync(workDir, { recursive: true })

console.log('> zip dist')
// Prefer Python zipfile so entries are clean ("index.html") without "./" prefixes.
const py = `
import os, zipfile
root = r'''${distDir.replace(/\\/g, '\\\\')}'''
out = r'''${zipPath.replace(/\\/g, '\\\\')}'''
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
    for dirpath, _, filenames in os.walk(root):
        for name in filenames:
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, root).replace('\\\\', '/')
            zf.write(full, rel)
print('zip_ok', out)
`
const pyResult = spawnSync('python', ['-c', py], { stdio: 'inherit' })
if (pyResult.status !== 0) {
  // Why: 没装 Python 时改用 tar，避免发布机因为缺解释器而中断。
  // Fallback for machines without python
  run('tar', ['-a', '-c', '-f', zipPath, '-C', distDir, '--exclude=./', '.'])
}

const zipBuffer = readFileSync(zipPath)
const checksum = createHash('sha256').update(zipBuffer).digest('hex')
const publicUrl = `${publicProtocol}://${publicHost}/updates/${zipName}`
const latest = {
  version,
  url: publicUrl,
  checksum,
  updatedAt: new Date().toISOString(),
}
const latestPath = join(workDir, 'latest.json')
writeFileSync(latestPath, JSON.stringify(latest, null, 2))

const ssh = ['-o', 'BatchMode=yes', '-i', sshKey]
// Why: zip 和 latest.json 必须一起覆盖，客户端会按 latest 去拉对应版本。
console.log(`> upload ${zipName}`)
run('scp', [...ssh, zipPath, `root@${host}:/var/www/shilv-updates/${zipName}`])
run('scp', [...ssh, latestPath, `root@${host}:/var/www/shilv-updates/latest.json`])

console.log(
  JSON.stringify(
    {
      ok: true,
      version,
      url: publicUrl,
      checksum,
      updateApi: `${publicProtocol}://${publicHost}/updates/api`,
    },
    null,
    2,
  ),
)
