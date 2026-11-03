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
const match = text.match(/https?:\/\/120\.77\.250\.125[^"'\\]*/)
console.log('baked_url', match ? match[0] : 'missing')
