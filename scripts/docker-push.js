/**
 * 构建并推送到阿里云 ACR。
 * 用法：先 docker login crpi-pufgcnkw5cd3g9j0.cn-shenzhen.personal.cr.aliyuncs.com
 *      再 npm run docker:push
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DOCKER_IMAGE, DOCKER_IMAGE_LATEST } from './docker-image.mjs'
import { version } from './write-server-version.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const isWin = process.platform === 'win32'
const versionTag = `${DOCKER_IMAGE}:v${version}`

function fail(msg) {
  console.error(`✗ ${msg}`)
  process.exit(1)
}

const DOCKER_BIN_WIN = 'C:\\Program Files\\Docker\\Docker\\resources\\bin'

/** Windows 下把 Docker Desktop bin 塞进 PATH，否则 build 时找不到 docker-credential-desktop */
function dockerEnv() {
  const env = { ...process.env }
  if (isWin && existsSync(DOCKER_BIN_WIN)) {
    env.Path = `${DOCKER_BIN_WIN};${env.Path || env.PATH || ''}`
    env.PATH = env.Path
  }
  return env
}

function findDocker() {
  const env = dockerEnv()
  const fromPath = spawnSync(isWin ? 'where' : 'which', ['docker'], {
    encoding: 'utf8',
    shell: isWin,
    env,
  })
  if (fromPath.status === 0 && String(fromPath.stdout || '').trim()) {
    return String(fromPath.stdout).trim().split(/\r?\n/)[0]
  }
  const p = join(DOCKER_BIN_WIN, 'docker.exe')
  if (existsSync(p)) return p
  fail('未找到 docker（请先启动 Docker Desktop）')
}

function run(docker, args) {
  console.log(`> docker ${args.join(' ')}`)
  const r = spawnSync(docker, args, { cwd: root, stdio: 'inherit', env: dockerEnv() })
  if (r.status !== 0) fail(`docker ${args.join(' ')} 失败`)
}

const docker = findDocker()
console.log(`\n═══ 推送 ACR ═══\n  ${DOCKER_IMAGE_LATEST}\n  ${versionTag}\n`)
console.log(`  server_version.json = ${version}（已与 package.json 对齐）\n`)
run(docker, ['build', '-t', DOCKER_IMAGE_LATEST, '-t', versionTag, '.'])
run(docker, ['push', DOCKER_IMAGE_LATEST])
run(docker, ['push', versionTag])
console.log('\n✓ 已推送至阿里云 ACR')
console.log(`\n⚠ 请确保 APK 版本号也是 ${version}，再去 Gitee 发版（客户端与服务端须一致才能通过握手）。\n`)
