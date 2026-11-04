/**
 * 用途：把 debug APK 复制到仓库根目录和桌面（中文名、英文名各一份），并核对包内 JS 是否写死了后端地址。
 * 前置环境变量：无。需已生成 android/app/build/outputs/apk/debug/app-debug.apk。
 * 危险操作：覆盖仓库根目录与桌面上的 拾旅-debug.apk、shi-lv-debug.apk。只拷贝，不上传。
 */
import { copyFileSync, readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'

const root = process.cwd()
const apkSrc = join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
const desktop = join(homedir(), 'Desktop')
const targets = [
  join(root, '拾旅-debug.apk'),
  join(root, 'shi-lv-debug.apk'),
  join(desktop, '拾旅-debug.apk'),
  join(desktop, 'shi-lv-debug.apk'),
]

for (const target of targets) {
  copyFileSync(apkSrc, target)
  const st = statSync(target)
  console.log(target, st.size, st.mtime.toISOString())
}

const assets = join(root, 'android', 'app', 'src', 'main', 'assets', 'public', 'assets')
const js = readdirSync(assets).find((name) => name.endsWith('.js'))
const text = readFileSync(join(assets, js), 'utf8')
// Why: 安装包里的后端地址在构建时写死，拷贝后立刻核对，避免发出仍指向错误主机的 APK。
const match = text.match(/https?:\/\/120\.77\.250\.125[^"'\\]*/)
console.log('baked_url', match ? match[0] : 'missing')
