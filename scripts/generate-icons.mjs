/**
 * 用途：从 public/icon.svg 生成 Web 用 PNG，以及 Android 各密度的启动图标和自适应前景图。
 * 前置环境变量：无。需要已安装 sharp，且 public/icon.svg 存在。
 * 危险操作：覆盖 public/icon-192.png、public/icon-512.png，以及 android mipmap-* 下的启动图标和背景色 XML。
 * 不回写 icon.svg。
 */
import sharp from 'sharp'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const publicDir = join(root, 'public')
const resDir = join(root, 'android', 'app', 'src', 'main', 'res')
const sourcePath = join(publicDir, 'icon.svg')

/** Why: 设计稿只读，本脚本只写出 PNG 和 mipmap，避免把导出结果回写成源 SVG。 */
const webIconSvg = await readFile(sourcePath, 'utf8')

/** Why: 去掉圆角后交给系统蒙版，旧启动器才能铺满图标槽。 */
const androidFullSvg = webIconSvg.replace(/\s*rx="112"/, '')

/** Why: 缩进安全区，避免自适应图标的圆角蒙版裁掉边缘。 */
const androidForegroundSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <g transform="translate(256 256) scale(0.78) translate(-256 -256)">
    ${webIconSvg.replace(/<\?xml[^>]*>/, '').replace(/<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')}
  </g>
</svg>`

const densities = {
  mdpi: { launcher: 48, foreground: 108 },
  hdpi: { launcher: 72, foreground: 162 },
  xhdpi: { launcher: 96, foreground: 216 },
  xxhdpi: { launcher: 144, foreground: 324 },
  xxxhdpi: { launcher: 192, foreground: 432 },
}

for (const size of [192, 512]) {
  const out = join(publicDir, `icon-${size}.png`)
  await sharp(Buffer.from(webIconSvg)).resize(size, size).png().toFile(out)
  console.log(`wrote ${out}`)
}

const fullBuf = Buffer.from(androidFullSvg)
const fgBuf = Buffer.from(androidForegroundSvg)

for (const [density, sizes] of Object.entries(densities)) {
  const dir = join(resDir, `mipmap-${density}`)
  await mkdir(dir, { recursive: true })

  const launcher = join(dir, 'ic_launcher.png')
  const round = join(dir, 'ic_launcher_round.png')
  const foreground = join(dir, 'ic_launcher_foreground.png')

  await sharp(fullBuf).resize(sizes.launcher, sizes.launcher).png().toFile(launcher)
  await sharp(fullBuf)
    .resize(sizes.launcher, sizes.launcher)
    .composite([
      {
        input: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${sizes.launcher}" height="${sizes.launcher}">
            <circle cx="${sizes.launcher / 2}" cy="${sizes.launcher / 2}" r="${sizes.launcher / 2}" fill="#fff"/>
          </svg>`,
        ),
        blend: 'dest-in',
      },
    ])
    .png()
    .toFile(round)

  await sharp(fgBuf).resize(sizes.foreground, sizes.foreground).png().toFile(foreground)

  console.log(`wrote mipmap-${density} launcher/round/foreground`)
}

await writeFile(
  join(resDir, 'values', 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#93C5FD</color>
</resources>
`,
)
console.log('updated ic_launcher_background to #93C5FD')
console.log(`source: ${sourcePath}`)
