/**
 * @file 日系极简 · 把高频硬编码色/硬阴影收敛到 Tailwind token
 * @description 只改 src 下 .ts/.tsx/.css；跳过 node_modules。可重复执行。
 */
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

const root = join(process.cwd(), 'src')
const exts = new Set(['.ts', '.tsx', '.css'])

/** 顺序很重要：先长串再短串，避免半截替换 */
const replacements = [
  // 弥散纸感阴影
  ['shadow-[0_4px_24px_rgba(0,0,0,0.02)]', 'shadow-paper'],
  ['shadow-[0_4px_20px_rgba(0,0,0,0.03)]', 'shadow-paper'],
  ['shadow-[0_4px_24px_rgba(15,23,42,0.05)]', 'shadow-paper'],
  ['shadow-[0_2px_10px_rgba(0,0,0,0.04)]', 'shadow-paper-sm'],
  ['shadow-[0_2px_10px_rgba(15,23,42,0.05)]', 'shadow-paper-sm'],
  ['shadow-[0_2px_8px_rgba(0,0,0,0.05)]', 'shadow-paper-sm'],
  ['shadow-[0_2px_8px_rgba(0,0,0,0.04)]', 'shadow-paper-sm'],
  ['shadow-[0_1px_2px_rgba(15,23,42,0.06)]', 'shadow-paper-sm'],
  ['shadow-md', 'shadow-paper'],

  // 边框灰阶
  ['border-gray-200/60', 'border-hairline/40'],
  ['border-gray-200/40', 'border-hairline/40'],
  ['border-gray-200', 'border-hairline/40'],
  ['border-gray-300', 'border-hairline/40'],
  ['border-[#e5e7eb]', 'border-hairline/40'],
  ['border-[#d4d4cf]/50', 'border-hairline/50'],
  ['border-[#d4d4cf]/30', 'border-hairline/30'],
  ['border-[#d4d4cf]', 'border-hairline/40'],
  ['border-[#e2e8f0]', 'border-line'],
  ['border-[#f1f5f9]', 'border-line-soft'],
  ['border-[#efece7]', 'border-hairline/30'],
  ['border-[#f0eeea]', 'border-hairline/30'],
  ['divide-[#f0eeea]', 'divide-hairline/40'],
  ['divide-[#efece7]', 'divide-hairline/40'],

  // 文本色
  ['text-[#4a5568]', 'text-ink'],
  ['text-[#1e293b]', 'text-ink-deep'],
  ['text-[#334155]', 'text-ink-deep'],
  ['text-[#37352f]', 'text-ink-body'],
  ['text-[#64748b]', 'text-ink-soft'],
  ['text-[#475569]', 'text-ink-soft'],
  ['text-[#94a3b8]', 'text-mute'],
  ['text-[#9ca3af]', 'text-mute-soft'],
  ['text-[#787774]', 'text-mute-warm'],
  ['text-[#c4c0ba]', 'text-mute-warm-soft'],
  ['text-[#9b9a97]', 'text-mute-warm-soft'],
  ['text-[#7a8a9e]', 'text-ink-soft'],
  ['text-[#b0b8c4]', 'text-mute'],

  // 背景色
  ['bg-[#4a5568]', 'bg-ink'],
  ['bg-[#fafaf8]', 'bg-paper'],
  ['bg-[#f5f5f4]', 'bg-canvas'],
  ['bg-[#fdfdfc]', 'bg-paper'],
  ['bg-[#fcfbf9]', 'bg-paper'],
  ['bg-[#f8fafc]', 'bg-paper'],
  ['bg-[#f1f5f9]', 'bg-line-soft'],
  ['bg-[#e2e8f0]', 'bg-line'],
  ['bg-[#e8e8e4]', 'bg-hairline'],
  ['bg-[#e8e8e3]', 'bg-hairline'],

  // 描边 / 环 / 渐变端点（类名内）
  ['border-t-[#4a5568]', 'border-t-ink'],
  ['border-[#4a5568]', 'border-ink'],
  ['ring-[#4a5568]/10', 'ring-ink/10'],
  ['from-[#4a5568]', 'from-ink'],
  ['to-[#4a5568]', 'to-ink'],
  ['from-[#5a6578]', 'from-ink'],

  // 半透明遮罩常用底
  ['bg-[#4a5568]/40', 'bg-ink/40'],
  ['bg-[#4a5568]/30', 'bg-ink/30'],
  ['bg-[#4a5568]/25', 'bg-ink/25'],
  ['bg-[#fafaf8]/90', 'bg-paper/90'],
  ['bg-[#f5f5f4]/90', 'bg-canvas/90'],

  // SVG 描边：跟随文字色
  ['stroke="#4a5568"', 'stroke="currentColor"'],
  ["stroke='#4a5568'", "stroke='currentColor'"],
  ['fill="#4a5568"', 'fill="currentColor"'],
]

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const path = join(dir, name)
    const st = statSync(path)
    if (st.isDirectory()) walk(path, out)
    else if (exts.has(extname(name))) out.push(path)
  }
  return out
}

let filesChanged = 0
let totalHits = 0

for (const file of walk(root)) {
  let text = readFileSync(file, 'utf8')
  let hits = 0
  for (const [from, to] of replacements) {
    if (!text.includes(from)) continue
    const parts = text.split(from)
    hits += parts.length - 1
    text = parts.join(to)
  }
  // 金额：列表里常见 font-semibold tabular → medium
  {
    const next = text.replace(
      /font-semibold(\s+tabular-nums)/g,
      'font-medium$1',
    )
    if (next !== text) {
      hits += 1
      text = next
    }
  }
  if (hits > 0) {
    writeFileSync(file, text)
    filesChanged += 1
    totalHits += hits
    console.log(`✓ ${file.replace(process.cwd() + '\\', '')} (+${hits})`)
  }
}

console.log(`\nDone: ${filesChanged} files, ~${totalHits} replacements`)
