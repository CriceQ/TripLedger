/**
 * 把 package.json 的 version 写入 public/server_version.json，
 * 供 Docker 镜像 pb_public 与客户端握手校验使用。
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const version = String(pkg.version || '').trim()
if (!/^\d+\.\d+\.\d+/.test(version)) {
  console.error(`✗ package.json version 无效：${version}`)
  process.exit(1)
}

const outDir = join(root, 'public')
mkdirSync(outDir, { recursive: true })
const outPath = join(outDir, 'server_version.json')
const payload = `${JSON.stringify({ version }, null, 2)}\n`
writeFileSync(outPath, payload, 'utf8')
console.log(`✓ 已写入 server_version.json → ${version}`)
export { version }
