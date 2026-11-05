/**
 * @file 一键发版：升版本 → 写公告 → 打包 APK → 上传 Gitee Release → 更新 version.json
 *
 * 用法：
 *   npm run release -- "新增了xxx功能，修复了yyy"
 *   npm run release
 *   node scripts/release.js "修复多选删除按钮定位"
 *
 * 环境变量（写入项目根 .env，勿提交）：
 *   GITEE_TOKEN          必填，私人令牌（projects 权限）
 *   GITEE_OWNER          默认 PencilSilent
 *   GITEE_REPO           默认 trip-ledger
 *   ANDROID_BUILD        release | debug，默认 release；无签名时自动回退 debug
 *   GITEE_TARGET_BRANCH  默认 main
 *
 * 发版成功后会自动：git commit + push origin，并 scp version.json 到更新服务器。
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

function bumpPatch(version) {
  const m = String(version).trim().match(/^(\d+)\.(\d+)\.(\d+)$/)
  if (!m) fail(`无法解析版本号：${version}（需要 x.y.z）`)
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`
}

/**
 * 把自由文本整理成 version.json 用的 releaseNotes 数组。
 * 按「新增 / 优化 / 修复」关键词分桶；单行描述归入重点更新。
 */
function formatReleaseNotes(raw) {
  const text = String(raw || '').trim()
  if (!text) return ['✨ 重点更新：\n- 日常维护与体验改进']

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
    sections.push(`✨ 重点更新：\n${focus.map((i) => `- ${i}`).join('\n')}`)
  }
  if (optimize.length) {
    sections.push(`🔧 体验优化：\n${optimize.map((i) => `- ${i}`).join('\n')}`)
  }
  if (fix.length) {
    sections.push(`🐞 问题修复：\n${fix.map((i) => `- ${i}`).join('\n')}`)
  }
  if (sections.length === 0) {
    sections.push(`✨ 重点更新：\n- ${text}`)
  }
  return sections
}

function readArgNotes() {
  // npm run release -- "desc" → argv 里在 -- 之后；直接 node 时为 argv[2..]
  const args = process.argv.slice(2).filter((a) => a !== '--')
  return args.join(' ').trim()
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
  const newVersion = bumpPatch(oldVersion)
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

  let buildType = prefer === 'debug' ? 'debug' : 'release'
  const primaryTask =
    buildType === 'debug' ? 'assembleDebug' : 'assembleRelease'

  log(c.cyan, `> ${gradlew} ${primaryTask}`)
  let ok = tryBuild(primaryTask)
  let apkPath = ok ? findBuiltApk(buildType) : null

  // 当前工程未配 release 签名时，assembleRelease 常产出不可装包或失败 → 回退 debug
  if (!apkPath || (buildType === 'release' && apkPath.endsWith('-unsigned.apk'))) {
    if (buildType === 'release') {
      log(
        c.yellow,
        '⚠ release 包不可用（可能未配置签名）。回退 assembleDebug（与现网发版一致）…',
      )
      buildType = 'debug'
      ok = tryBuild('assembleDebug')
      apkPath = ok ? findBuiltApk('debug') : null
    }
  }

  if (!apkPath) fail('未找到构建产物 APK')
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

async function giteeCreateRelease({ token, owner, repo, version, body, branch }) {
  const tag = `v${version}`
  const url = `https://gitee.com/api/v5/repos/${owner}/${repo}/releases`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      access_token: token,
      tag_name: tag,
      name: tag,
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

  // 1) 升版本
  const { version } = bumpVersions()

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

  // 构建前先写入带临时 apkUrl 的清单（构建会拷进 dist）；Gitee 成功后再覆盖为直链
  const pbApkUrl = `http://120.77.250.125/pb/downloads/TripLedger-${version}-android.apk`
  writeVersionJson({
    version,
    apkUrl: pbApkUrl,
    releaseNotes,
    notes: rawNotes,
  })

  // 3) 打包
  const { apkPath, buildType } = buildAndroidApk()
  const { dest, fileName } = stageApk(apkPath, version)
  log(c.green, `✓ 已复制到 ${dest}（buildType=${buildType}）`)

  // 4) Gitee Release
  const body = releaseNotes.join('\n\n')
  log(c.cyan, `> 创建 Gitee Release v${version}`)
  const release = await giteeCreateRelease({
    token,
    owner,
    repo,
    version,
    body,
    branch,
  })
  const releaseId = release.id
  if (!releaseId) fail(`Gitee 未返回 release id：${JSON.stringify(release)}`)

  log(c.cyan, `> 上传附件 ${fileName}`)
  const giteeUrl = await giteeUploadApk({
    token,
    owner,
    repo,
    releaseId,
    filePath: dest,
    fileName,
    version,
  })
  log(c.green, `✓ Gitee 直链：${giteeUrl}`)

  // 5) 最终 version.json（优先 Gitee 直链；同时保留 notes）
  const versionJsonPath = writeVersionJson({
    version,
    apkUrl: giteeUrl,
    releaseNotes,
    notes: rawNotes,
  })

  // 6) 提交并推送代码（不含 .env / releases APK）
  // Windows + shell:true 会把带空格的 -m 参数拆碎，故 commit/push 强制 shell:false
  const commitMsg = `发布 ${version}：${rawNotes.replace(/\s+/g, ' ').slice(0, 72)}`
  log(c.cyan, '> git add & commit & push')
  run('git', ['add', '-A'], { shell: isWin })
  const commit = spawnSync('git', ['commit', '-m', commitMsg], {
    cwd: root,
    encoding: 'utf8',
    shell: false,
  })
  if (commit.status === 0) {
    log(c.green, `✓ 已提交：${commitMsg}`)
    const push = spawnSync('git', ['push', 'origin', 'HEAD'], {
      cwd: root,
      stdio: 'inherit',
      shell: false,
    })
    if (push.status === 0) log(c.green, '✓ 已推送到 origin')
    else log(c.yellow, '⚠ git push 失败，请手动推送')
  } else {
    const out = `${commit.stdout || ''}${commit.stderr || ''}`
    if (/nothing to commit/i.test(out)) {
      log(c.dim, '（工作区无新变更可提交）')
    } else {
      log(c.yellow, `⚠ git commit 跳过：${out.trim().slice(0, 200) || '未知原因'}`)
    }
  }

  // 7) 同步服务器检查更新清单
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

  // 8) 摘要
  console.log('')
  log(c.green, c.bold + '发版成功！')
  log(c.green, `  版本号     ${version}`)
  log(c.blue, `  APK 链接   ${giteeUrl}`)
  log(c.blue, `  清单文件   ${versionJsonPath}`)
  log(c.dim, `  本地 APK   ${dest}`)
}

main().catch((err) => {
  fail(err instanceof Error ? err.message : String(err))
})
