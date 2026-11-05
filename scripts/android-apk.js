/**
 * @file 本地打 Android APK（正式 release / 测试 debug），可并存安装
 *
 * 用法：
 *   node scripts/android-apk.js debug
 *   node scripts/android-apk.js release
 *
 * 约定：先由 npm script 完成 `vite build` + `cap sync`，本脚本只跑 Gradle 并复制到 releases/。
 */
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const isWin = process.platform === 'win32'
const channel = String(process.argv[2] || '')
  .trim()
  .toLowerCase()

if (channel !== 'debug' && channel !== 'release') {
  console.error('用法: node scripts/android-apk.js <debug|release>')
  process.exit(1)
}

const androidDir = join(root, 'android')
const gradlew = isWin ? 'gradlew.bat' : './gradlew'
const task = channel === 'debug' ? 'assembleDebug' : 'assembleRelease'

console.log(`> ${gradlew} ${task}`)
const result = spawnSync(gradlew, [task], {
  cwd: androidDir,
  stdio: 'inherit',
  shell: isWin,
  env: process.env,
})
if (result.status !== 0) {
  console.error(`Gradle 失败（exit ${result.status ?? 1}）`)
  process.exit(result.status ?? 1)
}

const base = join(root, 'android', 'app', 'build', 'outputs', 'apk', channel)
const candidates =
  channel === 'release'
    ? [join(base, 'app-release.apk'), join(base, 'app-release-unsigned.apk')]
    : [join(base, 'app-debug.apk')]

const apkPath = candidates.find((p) => existsSync(p))
if (!apkPath) {
  console.error('未找到 APK 产物')
  process.exit(1)
}

const outDir = join(root, 'releases')
mkdirSync(outDir, { recursive: true })
const fileName =
  channel === 'debug'
    ? 'TripLedger-dev-debug.apk'
    : 'TripLedger-prod-release.apk'
const dest = join(outDir, fileName)
copyFileSync(apkPath, dest)

console.log(`✓ ${channel} APK：${apkPath}`)
console.log(`✓ 已复制到 ${dest}`)
console.log(
  channel === 'debug'
    ? '包名 com.travel.expense.debug · 桌面名「拾旅 Dev」'
    : '包名 com.travel.expense · 桌面名「拾旅」',
)
