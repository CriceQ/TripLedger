/**
 * @file 一键发版：升版本 → 打包 → 先提交推送代码 → 再创建 Gitee Release 上传 APK
 *
 * 顺序故意是「先 git push，再开 Release」：
 * Gitee 发行页的「最后提交信息」取创建 Release 时的 HEAD，
 * 若先上传再提交，页面会显示上一版的 commit 说明。
 *
 * 用法：
 *   npm run release -- "新增了xxx功能，修复了yyy"
 *   npm run release
 *
 * 环境变量（写入项目根 .env，勿提交）：
 *   GITEE_TOKEN / GITEE_OWNER / GITEE_REPO / ANDROID_BUILD / GITEE_TARGET_BRANCH
 */
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { stdin as input, stdout as output } from 'node:process'
import readline from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const isWin = process.platform === 'win32'

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
}

function log(color, msg) {
  console.log(`${color}${msg}${c.reset}`)
}

function fail(msg) {
  console.error(`${c.red}${c.bold}✗ ${msg}${c.reset}`)
  process.exit(1)
}

/** 从若干路径加载 KEY=VALUE 到 process.env（已存在的不覆盖） */
function loadEnvFiles(paths) {
  for (const file of paths) {
    if (!file || !existsSync(file)) continue
    const text = readFileSync(file, 'utf8')
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim()
      if (!line || line.startsWith('#')) continue
      const eq = line.indexOf('=')
      if (eq <= 0) continue
      const key = line.slice(0, eq).trim()
      let value = line.slice(eq + 1).trim()
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1)
      }
      if (process.env[key] === undefined) process.env[key] = value
    }
  }
}

function run(command, args, opts = {}) {
  log(c.cyan, `> ${command} ${args.join(' ')}`)
  const result = spawnSync(command, args, {
    cwd: opts.cwd || root,
    stdio: 'inherit',
    shell: opts.shell ?? isWin,
    env: { ...process.env, ...opts.env },
  })
  if (result.status !== 0) {
    fail(`命令失败（exit ${result.status ?? 1}）：${command} ${args.join(' ')}`)
  }
}

function parseSemVer(version) {
  const m = String(version).trim().match(/^(\d+)\.(\d+)\.(\d+)$/)
  if (!m) fail(`无法解析版本号：${version}（需要 x.y.z）`)
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) }
}

/** @param {'patch'|'minor'|'major'} level */
function bumpVersion(version, level = 'patch') {
  const { major, minor, patch } = parseSemVer(version)
  if (level === 'major') return `${major + 1}.0.0`
  if (level === 'minor') return `${major}.${minor + 1}.0`
  return `${major}.${minor}.${patch + 1}`
}

function bumpPatch(version) {
  return bumpVersion(version, 'patch')
}

/**
 * 把自由文本整理成 version.json 用的 releaseNotes 数组。
 * 按「新增 / 优化 / 修复」关键词分桶；单行描述归入重点更新。
 */
function formatReleaseNotes(raw) {
  const text = String(raw || '').trim()
  if (!text) return ['重点更新：\n- 日常维护与体验改进']

  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text)
      if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
        return parsed
      }
    } catch {
      // 当作普通文案
    }
  }

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•、]\s*/, '').trim())
    .filter(Boolean)

  // 逗号 / 中文顿号分隔的单行：拆成多条
  const bullets =
    lines.length === 1 && /[，,]/.test(lines[0])
      ? lines[0]
          .split(/[，,]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : lines

  const highlight = []
  const optimize = []
  const fix = []
  const other = []

  for (const item of bullets) {
    if (/修复|bug|崩溃|错误|中断|损坏/i.test(item)) fix.push(item)
    else if (/优化|体验|性能|改进|打磨/i.test(item)) optimize.push(item)
    else if (/新增|支持|功能|上线|实现/i.test(item)) highlight.push(item)
    else other.push(item)
  }

  const sections = []
  const focus = [...highlight, ...other]
  if (focus.length) {
    sections.push(`重点更新：\n${focus.map((i) => `- ${i}`).join('\n')}`)
  }
  if (optimize.length) {
    sections.push(`体验优化：\n${optimize.map((i) => `- ${i}`).join('\n')}`)
  }
  if (fix.length) {
    sections.push(`问题修复：\n${fix.map((i) => `- ${i}`).join('\n')}`)
  }
  if (sections.length === 0) {
    sections.push(`重点更新：\n- ${text}`)
  }
  return sections
}

function readArgNotes() {
  // npm run release -- "desc" → argv 里在 -- 之后；直接 node 时为 argv[2..]
  const args = process.argv.slice(2).filter((a) => a !== '--')
  return args.join(' ').trim()
}

/**
 * 发版前 Schema 闸门：有库表变更时必须先完成服务端迁移，再打客户端包。
 * 跳过方式：RELEASE_SKIP_SCHEMA_GATE=1（仅自动化/紧急场景）。
 */
async function confirmSchemaMigrationGate() {
  if (String(process.env.RELEASE_SKIP_SCHEMA_GATE || '').trim() === '1') {
    log(c.yellow, '⚠ 已跳过 Schema 闸门（RELEASE_SKIP_SCHEMA_GATE=1）')
    return
  }

  const rl = readline.createInterface({ input, output })
  try {
    const ans = await rl.question(
      `${c.yellow}⚠️ 本次更新是否包含 PocketBase 的 Schema 变更（加表/加字段）？(y/N) ${c.reset}`,
    )
    if (!/^y(es)?$/i.test(String(ans || '').trim())) {
      log(c.dim, '（无 Schema 变更，继续客户端发版）')
      return
    }

    console.log('')
    log(c.yellow, '请先完成服务端数据库迁移，再继续打包：')
    log(
      c.dim,
      '  1) 在 /opt/TripLedger：git pull && docker compose -f docker-compose.prod.yml up -d --build',
    )
    log(
      c.dim,
      '  2) serve 会自动执行镜像内 pb_migrations；确认 Admin 字段/表已就绪',
    )
    log(
      c.dim,
      '  详情见 docs/DEPLOYMENT.md「三步走 / 数据库变更」',
    )
    console.log('')

    const done = await rl.question(
      `${c.yellow}已确认服务端迁移完成？继续客户端发版 (y/N) ${c.reset}`,
    )
    if (!/^y(es)?$/i.test(String(done || '').trim())) {
      fail(
        '已中止发版：请先登录服务器完成迁移（migrate up / 重建容器）后再运行 npm run release',
      )
    }
    log(c.green, '✓ 已确认 Schema 迁移完成，继续客户端发版')
  } finally {
    rl.close()
  }
}

function gitLastCommitMessage() {
  const result = spawnSync('git', ['log', '-1', '--pretty=%B'], {
    cwd: root,
    encoding: 'utf8',
    shell: isWin,
  })
  if (result.status !== 0) return ''
  return String(result.stdout || '').trim()
}

function bumpVersions() {
  const pkgPath = join(root, 'package.json')
  const gradlePath = join(root, 'android', 'app', 'build.gradle')
  if (!existsSync(pkgPath) || !existsSync(gradlePath)) {
    fail('找不到 package.json 或 android/app/build.gradle')
  }

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  const oldVersion = String(pkg.version || '').trim()
  const bumpLevel = String(process.env.RELEASE_BUMP || 'patch')
    .trim()
    .toLowerCase()
  if (!['patch', 'minor', 'major'].includes(bumpLevel)) {
    fail(`RELEASE_BUMP 无效：${bumpLevel}（可用 patch / minor / major）`)
  }
  const newVersion = bumpVersion(oldVersion, bumpLevel)
  pkg.version = newVersion
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8')

  let gradle = readFileSync(gradlePath, 'utf8')
  const codeMatch = gradle.match(/versionCode\s+(\d+)/)
  if (!codeMatch) fail('build.gradle 中未找到 versionCode')
  const oldCode = Number(codeMatch[1])
  const newCode = oldCode + 1
  if (!/versionName\s+"[^"]+"/.test(gradle)) {
    fail('build.gradle 中未找到 versionName')
  }
  gradle = gradle
    .replace(/versionCode\s+\d+/, `versionCode ${newCode}`)
    .replace(/versionName\s+"[^"]+"/, `versionName "${newVersion}"`)
  writeFileSync(gradlePath, gradle, 'utf8')

  log(
    c.green,
    `✓ 版本 ${oldVersion} → ${newVersion}（versionCode ${oldCode} → ${newCode}）`,
  )
  return { version: newVersion, versionCode: newCode }
}

function writeVersionJson({ version, apkUrl, releaseNotes, notes }) {
  const path = join(root, 'public', 'version.json')
  const payload = {
    version,
    apkUrl,
    iosUrl: '',
    releaseNotes,
    notes: notes || releaseNotes.map((s) => s.replace(/\n/g, ' / ')).join('；'),
  }
  writeFileSync(path, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
  return path
}

function findBuiltApk(buildType) {
  const base = join(root, 'android', 'app', 'build', 'outputs', 'apk', buildType)
  const candidates =
    buildType === 'release'
      ? [
          join(base, 'app-release.apk'),
          join(base, 'app-release-unsigned.apk'),
        ]
      : [join(base, 'app-debug.apk')]
  return candidates.find((p) => existsSync(p)) || null
}

function buildAndroidApk() {
  run(isWin ? 'npm.cmd' : 'npm', ['run', 'build'])
  run(isWin ? 'npx.cmd' : 'npx', ['cap', 'sync', 'android'])

  const androidDir = join(root, 'android')
  const gradlew = isWin ? 'gradlew.bat' : './gradlew'
  const prefer = (process.env.ANDROID_BUILD || 'release').toLowerCase()

  const tryBuild = (task) => {
    const result = spawnSync(gradlew, [task], {
      cwd: androidDir,
      stdio: 'inherit',
      shell: isWin,
      env: process.env,
    })
    return result.status === 0
  }

  // debug = 测试包名 com.travel.expense.debug，禁止作为 Gitee 正式发版产物
  if (prefer === 'debug') {
    fail(
      'ANDROID_BUILD=debug 会打出「拾旅 Dev」测试包，不能用于 npm run release。请改用 release，或本地执行 npm run build:android:debug。',
    )
  }

  const buildType = 'release'
  const primaryTask = 'assembleRelease'

  log(c.cyan, `> ${gradlew} ${primaryTask}`)
  const ok = tryBuild(primaryTask)
  const apkPath = ok ? findBuiltApk(buildType) : null

  // release 已在 build.gradle 用 debug 签名兜底，应能直接安装正式包名 com.travel.expense。
  if (!apkPath) {
    fail(
      '未找到可用的 release APK。请检查 android/app/build.gradle 的 release.signingConfig，勿回退 debug（测试包名）。',
    )
  }
  if (apkPath.endsWith('-unsigned.apk')) {
    fail('release APK 未签名，无法安装。请配置 signingConfig 后再发版。')
  }

  log(c.green, `✓ APK：${apkPath}`)
  return { apkPath, buildType }
}

function stageApk(apkPath, version) {
  const outDir = join(root, 'releases')
  mkdirSync(outDir, { recursive: true })
  const fileName = `TripLedger-${version}-android.apk`
  const dest = join(outDir, fileName)
  copyFileSync(apkPath, dest)
  return { dest, fileName }
}

/** Gitee Release 标题：必须带清晰版本号，如 v1.6.1 - 新增XX */
function buildReleaseTitle(version, rawNotes) {
  const summary = String(rawNotes || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48)
  return summary ? `v${version} - ${summary}` : `v${version}`
}

/** Release 正文：版本对齐提示置顶 + 公告 */
function buildReleaseBody(version, releaseNotes) {
  const align =
    `⚠️ 如果你需要从源码部署服务端，请确保你的 docker-compose.yml 中拉取的镜像标签与此版本号一致（即 \`image: .../app:${version}\`）。\n` +
    `也可在部署目录 \`.env\` 中设置 \`TRIPLEDGER_VERSION=${version}\`，再执行 \`docker compose pull\`。\n\n`
  return `${align}${releaseNotes.join('\n\n')}`
}

async function giteeCreateRelease({ token, owner, repo, version, name, body, branch }) {
  const tag = `v${version}`
  const url = `https://gitee.com/api/v5/repos/${owner}/${repo}/releases`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      access_token: token,
      tag_name: tag,
      name: name || tag,
      body,
      target_commitish: branch,
      prerelease: false,
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    // 标签 / Release 已存在：尝试拉取已有 Release
    const listRes = await fetch(
      `https://gitee.com/api/v5/repos/${owner}/${repo}/releases?access_token=${encodeURIComponent(token)}&page=1&per_page=20`,
    )
    const list = await listRes.json().catch(() => [])
    const existing = Array.isArray(list)
      ? list.find((r) => r.tag_name === tag || r.name === tag)
      : null
    if (existing?.id) {
      log(c.yellow, `⚠ Gitee Release ${tag} 已存在，复用 id=${existing.id}`)
      return existing
    }
    fail(
      `创建 Gitee Release 失败 HTTP ${res.status}：${JSON.stringify(data)}`,
    )
  }
  return data
}

async function giteeUploadApk({
  token,
  owner,
  repo,
  releaseId,
  filePath,
  fileName,
  version,
}) {
  const buf = readFileSync(filePath)
  const form = new FormData()
  form.append('file', new Blob([buf]), fileName)

  const url = `https://gitee.com/api/v5/repos/${owner}/${repo}/releases/${releaseId}/attach_files?access_token=${encodeURIComponent(token)}`
  const res = await fetch(url, { method: 'POST', body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    fail(`上传 APK 附件失败 HTTP ${res.status}：${JSON.stringify(data)}`)
  }

  const fromApi =
    data.browser_download_url ||
    data.browserDownloadUrl ||
    (data.id
      ? `https://gitee.com/${owner}/${repo}/attach_files/${data.id}/download`
      : '')

  if (fromApi) return fromApi
  return `https://gitee.com/${owner}/${repo}/releases/download/v${version}/${fileName}`
}

async function main() {
  const seaEnv = join(
    'E:',
    'Software',
    'Common',
    'SeaDrive',
    'seadrive_root',
    'seadrive_root',
    '我的资料库',
    '拾旅Wi',
    'env',
    '.env',
  )
  loadEnvFiles([
    join(root, '.env'),
    join(root, '.env.local'),
    join(homedir(), '.tripledger.env'),
    seaEnv,
  ])

  const token = (process.env.GITEE_TOKEN || process.env.GITEE_ACCESS_TOKEN || '').trim()
  const owner = (process.env.GITEE_OWNER || 'PencilSilent').trim()
  const repo = (process.env.GITEE_REPO || 'trip-ledger').trim()
  const branch = (process.env.GITEE_TARGET_BRANCH || 'main').trim()

  if (!token) {
    fail(
      '缺少 GITEE_TOKEN。请写入项目根 .env，或设置环境变量后再运行。',
    )
  }

  log(c.bold, '\n═══ 拾旅一键发版 ═══\n')
  log(
    c.yellow,
    '⚠⚠⚠ 请确保已成功执行 npm run docker:push，且镜像 Tag 与即将发布的 APK 版本一致（同时推送 :<version> 与 :latest）。\n',
  )

  // 0) Schema 闸门（在升版本 / build / 打 APK 之前）
  await confirmSchemaMigrationGate()

  // 1) 升版本
  const { version } = bumpVersions()
  log(
    c.yellow,
    `\n⚠⚠⚠ 版本对齐检查：本版 APK = ${version} → 镜像须已存在\n` +
      `    crpi-.../circe/app:${version}\n` +
      `    crpi-.../circe/app:latest\n` +
      `    若尚未推送，请另开终端执行：npm run docker:push\n`,
  )

  // 2) Release Notes
  const rawNotes = readArgNotes() || gitLastCommitMessage()
  if (!rawNotes) {
    fail('未提供更新描述，且读不到最近 git commit。请：npm run release -- "说明"')
  }
  const releaseNotes = formatReleaseNotes(rawNotes)
  log(c.blue, '✓ 发布公告：')
  for (const section of releaseNotes) {
    console.log(`${c.dim}${section}${c.reset}\n`)
  }

  // 直链可按约定预先写出，便于先提交再上传（发行页挂到本次 commit）
  const fileName = `TripLedger-${version}-android.apk`
  const giteeUrl = `https://gitee.com/${owner}/${repo}/releases/download/v${version}/${fileName}`
  const versionJsonPath = writeVersionJson({
    version,
    apkUrl: giteeUrl,
    releaseNotes,
    notes: rawNotes,
  })

  // 3) 打包
  const { apkPath, buildType } = buildAndroidApk()
  const { dest } = stageApk(apkPath, version)
  log(c.green, `✓ 已复制到 ${dest}（buildType=${buildType}）`)

  // 4) 先提交并推送 —— Gitee Release 会引用此刻的 HEAD 说明
  // Windows + shell:true 会把带空格的 -m 拆碎，commit/push 强制 shell:false
  const commitMsg = `发布 ${version}：${rawNotes.replace(/\s+/g, ' ').slice(0, 72)}`
  log(c.cyan, '> git add & commit & push（先于 Release）')
  run('git', ['add', '-A'], { shell: isWin })
  const commit = spawnSync('git', ['commit', '-m', commitMsg], {
    cwd: root,
    encoding: 'utf8',
    shell: false,
  })
  if (commit.status === 0) {
    log(c.green, `✓ 已提交：${commitMsg}`)
  } else {
    const out = `${commit.stdout || ''}${commit.stderr || ''}`
    if (!/nothing to commit/i.test(out)) {
      fail(`git commit 失败：${out.trim().slice(0, 300) || '未知原因'}`)
    }
    log(c.dim, '（工作区无新变更，沿用当前 HEAD）')
  }
  const push = spawnSync('git', ['push', 'origin', 'HEAD'], {
    cwd: root,
    stdio: 'inherit',
    shell: false,
  })
  if (push.status !== 0) fail('git push 失败，已中止上传 Release，避免发行页挂错提交')
  log(c.green, '✓ 已推送到 origin')

  // 5) 再创建 Gitee Release 并上传 APK（此时 HEAD 已是本版说明）
  const releaseName = buildReleaseTitle(version, rawNotes)
  const body = buildReleaseBody(version, releaseNotes)
  log(c.cyan, `> 创建 Gitee Release ${releaseName}`)
  const release = await giteeCreateRelease({
    token,
    owner,
    repo,
    version,
    name: releaseName,
    body,
    branch,
  })
  const releaseId = release.id
  if (!releaseId) fail(`Gitee 未返回 release id：${JSON.stringify(release)}`)

  log(c.cyan, `> 上传附件 ${fileName}`)
  const uploadedUrl = await giteeUploadApk({
    token,
    owner,
    repo,
    releaseId,
    filePath: dest,
    fileName,
    version,
  })
  log(c.green, `✓ Gitee 直链：${uploadedUrl || giteeUrl}`)

  // 6) 同步服务器检查更新清单
  const sshKey = join(homedir(), '.ssh', 'id_ed25519')
  if (existsSync(sshKey)) {
    log(c.cyan, '> scp version.json → 更新服务器')
    const scp = spawnSync(
      'scp',
      [
        '-o',
        'BatchMode=yes',
        '-i',
        sshKey,
        versionJsonPath,
        'root@120.77.250.125:/opt/pocketbase/pb_public/version.json',
      ],
      { cwd: root, stdio: 'inherit', shell: isWin },
    )
    if (scp.status === 0) log(c.green, '✓ 服务器 version.json 已更新')
    else log(c.yellow, '⚠ 上传 version.json 失败，请手动 scp')
  } else {
    log(c.yellow, '⚠ 未找到 SSH 密钥，请手动上传 version.json')
  }

  // 7) 摘要
  console.log('')
  log(c.green, c.bold + '发版成功！')
  log(c.green, `  版本号     ${version}`)
  log(c.blue, `  APK 链接   ${uploadedUrl || giteeUrl}`)
  log(c.blue, `  清单文件   ${versionJsonPath}`)
  log(c.dim, `  本地 APK   ${dest}`)
  log(
    c.yellow,
    `\n⚠⚠⚠ 请再次确认：已执行 npm run docker:push，且镜像 Tag 与 APK 均为 ${version}\n` +
      `    用户部署请设置 TRIPLEDGER_VERSION=${version}\n`,
  )
}

main().catch((err) => {
  fail(err instanceof Error ? err.message : String(err))
})
