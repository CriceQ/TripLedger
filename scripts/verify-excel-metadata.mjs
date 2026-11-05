/**
 * 本地校验：导出含 metadata 的 xlsx → 再导入，确认专属列往返正确；
 * 同时写出 releases/ 下的检查文件，可用 Excel 打开看表头。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)

// 用 vite-node 跑 TS 更稳；本脚本被 vite-node 加载时走下方动态 import。
async function main() {
  const excel = await import(pathToFileURL(join(root, 'src/excel.ts')).href)
  const outDir = join(root, 'releases')
  mkdirSync(outDir, { recursive: true })

  const sampleExpenses = [
    {
      id: '1',
      date: '2026-04-01',
      time: '09:30',
      location: '',
      tripName: '示例行程',
      category: '交通',
      item: '北京 - 上海',
      amount: 553,
      currency: 'CNY',
      paymentMethod: '支付宝',
      receipt: '',
      note: '',
      metadata: { origin: '北京', destination: '上海', transportNo: 'G123' },
      createdById: '',
      createdByName: '',
      created: '',
    },
    {
      id: '2',
      date: '2026-04-01',
      time: '18:00',
      location: '',
      tripName: '示例行程',
      category: '住宿',
      item: '全季酒店（人民广场）',
      amount: 468,
      currency: 'CNY',
      paymentMethod: '微信',
      receipt: '',
      note: '含早',
      metadata: { lodgingName: '全季酒店（人民广场）' },
      createdById: '',
      createdByName: '',
      created: '',
    },
    {
      id: '3',
      date: '2026-04-02',
      time: '12:00',
      location: '',
      tripName: '示例行程',
      category: '餐饮',
      item: '午饭',
      amount: 88,
      currency: 'CNY',
      paymentMethod: '现金',
      receipt: '',
      note: '',
      createdById: '',
      createdByName: '',
      created: '',
    },
  ]

  const exportBuf = excel.buildExpensesWorkbookBuffer(sampleExpenses)
  const exportPath = join(outDir, '拾旅_metadata导出检查.xlsx')
  writeFileSync(exportPath, Buffer.from(exportBuf))

  const templateBuf = excel.buildImportTemplateBuffer()
  const templatePath = join(outDir, '拾旅_导入模板.xlsx')
  writeFileSync(templatePath, Buffer.from(templateBuf))

  const XLSX = require('xlsx')
  const exported = XLSX.read(exportBuf, { type: 'array' })
  const sheet = exported.Sheets[exported.SheetNames[0]]
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })
  const headers = matrix[0]
  console.log('导出表头:', headers.join(' | '))

  const expected = [
    '日期',
    '时间',
    '所属行程',
    '类别',
    '项目/说明',
    '出发地',
    '目的地',
    '航班/车次',
    '酒店名称',
    '金额',
    '币种',
    '支付方式',
    '备注',
  ]
  if (JSON.stringify(headers) !== JSON.stringify(expected)) {
    throw new Error(`表头不符\n期望: ${expected.join(',')}\n实际: ${headers.join(',')}`)
  }

  const file = new File([exportBuf], 'export-check.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const { drafts, skipped } = await excel.parseSpreadsheetFile(file)
  if (skipped !== 0) throw new Error(`不应跳过行，实际 skipped=${skipped}`)
  if (drafts.length !== 3) throw new Error(`期望 3 笔，实际 ${drafts.length}`)

  const transport = drafts.find((d) => d.category === '交通')
  const lodging = drafts.find((d) => d.category === '住宿')
  const food = drafts.find((d) => d.category === '餐饮')

  if (!transport?.metadata || transport.metadata.origin !== '北京' || transport.metadata.destination !== '上海' || transport.metadata.transportNo !== 'G123') {
    throw new Error(`交通 metadata 还原失败: ${JSON.stringify(transport?.metadata)}`)
  }
  if (!lodging?.metadata || lodging.metadata.lodgingName !== '全季酒店（人民广场）') {
    throw new Error(`住宿 metadata 还原失败: ${JSON.stringify(lodging?.metadata)}`)
  }
  if (food?.metadata) {
    throw new Error(`餐饮不应带 metadata: ${JSON.stringify(food.metadata)}`)
  }
  if (transport.item !== '北京 - 上海' || lodging.item !== '全季酒店（人民广场）') {
    throw new Error(`item 还原失败: transport=${transport.item}, lodging=${lodging.item}`)
  }

  // 旧表无专属列：仍应导入成功且无 metadata
  const legacyCsv = [
    '日期,时间,所属行程,类别,项目/说明,金额,币种,支付方式,备注',
    '2026-04-01,10:00,旧行程,交通,高铁,100,CNY,微信,',
  ].join('\n')
  const legacy = excel.parseCsvImport(legacyCsv)
  if (legacy.drafts.length !== 1 || legacy.drafts[0].metadata) {
    throw new Error(`旧表兼容失败: ${JSON.stringify(legacy)}`)
  }

  console.log('往返校验通过')
  console.log('已写出:', exportPath)
  console.log('已写出:', templatePath)
  console.log('交通 metadata:', transport.metadata)
  console.log('住宿 metadata:', lodging.metadata)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
