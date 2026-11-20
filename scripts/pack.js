/**
 * 本地一键离线安装包：docker build → save tar → 打 zip
 * 用法：npm run pack（需本机 Docker 可用）
 */
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DOCKER_IMAGE_LATEST } from './docker-image.mjs'
import { version } from './write-server-version.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const isWin = process.platform === 'win32'
const IMAGE = DOCKER_IMAGE_LATEST

function fail(msg) {
  console.error(`✗ ${msg}`)
  process.exit(1)
}

function run(command, args, opts = {}) {
  console.log(`> ${command} ${args.join(' ')}`)
  const r = spawnSync(command, args, {
    cwd: opts.cwd || root,
    stdio: 'inherit',
    shell: opts.shell ?? false,
    env: process.env,
  })
  if (r.status !== 0) {
    fail(`命令失败（exit ${r.status ?? 1}）：${command} ${args.join(' ')}`)
  }
}

function findDocker() {
  const fromPath = spawnSync(isWin ? 'where' : 'which', ['docker'], {
    encoding: 'utf8',
    shell: isWin,
  })
  if (fromPath.status === 0 && String(fromPath.stdout || '').trim()) {
    return 'docker'
  }
  const candidates = [
    'C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe',
    '/usr/bin/docker',
    '/usr/local/bin/docker',
  ]
  for (const p of candidates) {
    if (existsSync(p)) return p
  }
  fail('未找到 docker。请先启动 Docker Desktop / 安装 Docker。')
}

const docker = findDocker()
const tarPath = join(root, 'tripledger.tar')
const distDir = join(root, 'dist-installer')
const zipName = `TripLedger-Installer-v${version}.zip`
const zipPath = join(root, zipName)

console.log(`\n═══ 拾旅离线安装包 v${version} ═══\n`)

run(docker, ['build', '-t', IMAGE, '.'])
run(docker, ['save', IMAGE, '-o', tarPath])

if (!existsSync(tarPath) || statSync(tarPath).size < 1_000_000) {
  fail(`镜像导出异常：${tarPath}`)
}

rmSync(distDir, { recursive: true, force: true })
mkdirSync(distDir, { recursive: true })

const shSrc = join(root, 'deploy', 'tripledger.sh')
const composeSrc = join(root, 'deploy', 'docker-compose.yml')
if (!existsSync(shSrc) || !existsSync(composeSrc)) {
  fail('缺少 deploy/tripledger.sh 或 deploy/docker-compose.yml')
}

const installSrc = join(root, 'deploy', 'tripledger_install.sh')
if (!existsSync(installSrc)) {
  fail('缺少 deploy/tripledger_install.sh')
}
copyFileSync(tarPath, join(distDir, 'tripledger.tar'))
// 安装包目录扁平：../pb_* → ./pb_*
writeFileSync(
  join(distDir, 'docker-compose.yml'),
  readFileSync(composeSrc, 'utf8')
    .replaceAll('../pb_data:', './pb_data:')
    .replaceAll('../pb_hooks:', './pb_hooks:'),
)
copyFileSync(shSrc, join(distDir, 'tripledger.sh'))
copyFileSync(installSrc, join(distDir, 'tripledger_install.sh'))
const envExampleSrc = join(root, 'deploy', '.env.server.example')
if (existsSync(envExampleSrc)) {
  copyFileSync(envExampleSrc, join(distDir, '.env.server.example'))
}

rmSync(zipPath, { force: true })
if (isWin) {
  run('powershell', [
    '-NoProfile',
    '-Command',
    `Compress-Archive -Path (Join-Path '${distDir.replace(/'/g, "''")}' '*') -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`,
  ])
} else {
  run(
    'zip',
    [
      '-r',
      '-q',
      zipPath,
      'tripledger.tar',
      'docker-compose.yml',
      'tripledger.sh',
      'tripledger_install.sh',
      '.env.server.example',
    ],
    { cwd: distDir },
  )
}

const mb = (statSync(zipPath).size / (1024 * 1024)).toFixed(1)
console.log(`\n✓ 安装包已生成：\n  ${zipPath}\n  约 ${mb} MB\n`)
console.log('服务器：解压后执行  sudo bash tripledger_install.sh\n')
