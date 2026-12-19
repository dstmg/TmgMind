import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { exportExcel, restoreOutline } from './excel28.ts'

const leaf = (id, t, extra = {}) => ({ id, t, c: [], ...extra })
const safeName = "'商品 /?*<>:[] \\ 经营💡".repeat(5)
const product = {
  platform: '淘宝',
  sku: '000000012345678901234',
  shop: '模拟<小店>',
  price: 79.08,
  sales: 0,
  cost: 35,
  pack: 0,
  shipping: 4.5,
  promo: 10,
  fee: 3.5,
  point: '@数据',
  imageUrl: 'https://example.invalid/1.png',
}
const ad = { spend: 0, revenue: 100, target: 3.5 }
const metrics = {
  date: '2026-12-18',
  impressions: 100,
  clicks: 24,
  visitors: 0,
  orders: 2,
  paid: 300,
  formula: '点击 / 展现',
  label: '点击率',
  percent: true,
  history: [
    { date: '2026-12-14', spend: 10, clicks: 0, revenue: 20 },
    { date: '2026-12-15', spend: 0, orders: 2 },
  ],
}
const note = '  开始<&>\n' + 'x'.repeat(31991) + '💡 分段 ' + '中'.repeat(67980) + '结束  '
const doc = {
  root: leaf('other', '画布二'),
  index: 1,
  title: safeName,
  links: [],
  pages: [
    {
      title: safeName,
      index: 0,
      root: leaf('root', '导图 & <模拟>', {
        fold: true,
        c: [
          leaf('first', '=1+2', {
            product,
            ad,
            metrics,
            task: false,
            due: '2026-12-19',
            owner: '模拟人',
            priority: 1,
            progress: 0,
            note,
            tag: '+去冰',
            desc: '=-说明',
            url: 'https://example.invalid/a?x=1&y=2',
            c: [
              leaf('second', '合计', { task: true, priority: 2, progress: 100, product: { sku: '00001' } }),
            ],
          }),
          leaf('third', '@新分支'),
        ],
      }),
    },
    { title: 'History', index: 2, root: leaf('empty', '单节点') },
  ],
}
const blob = exportExcel(doc)
assert.equal(blob.type, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
const xlsx = new Uint8Array(await blob.arrayBuffer())
const data = unzipSync(xlsx)
const xml = (name) => strFromU8(data[name])
const sheet = xml('xl/worksheets/sheet1.xml')
assert.doesNotMatch(sheet, /<f[ >]/)
assert.match(sheet, /<t xml:space="preserve">=1\+2<\/t>/)
assert.match(sheet, /<v>0<\/v>/)
assert.match(sheet, /000000012345678901234/)
assert.match(sheet, /state="frozen"/)
assert.match(sheet, /备注续4/)
assert.match(sheet, /导图 &amp; &lt;模拟&gt;/)
assert.equal((xml('xl/workbook.xml').match(/<sheet /g) || []).length, 3)
assert(!Object.keys(data).some((x) => x.includes('externalLinks')))
const cols = ['节点名称', '节点序号', '父节点序号', '商品ID', '推广花费']
const rows = [
  ['子', '2', '1', '0001', '0'],
  ['父', '1', '', '0001', ''],
]
const restored = restoreOutline(rows, cols)
assert.equal(restored[0].c[0].t, '子')
assert.equal(restored[0].c[0].ad.spend, 0)
assert.equal(restored[0].product.sku, '0001')
assert.equal(restored[0].ad, undefined)
assert.throws(() => restoreOutline([['自环', '1', '1']], cols), /循环/)
assert.throws(() => restoreOutline([['悬挂', '1', '9']], cols), /缺少父节点/)
assert.throws(
  () =>
    restoreOutline(
      [
        ['重复', '1', ''],
        ['重复', '1', ''],
      ],
      cols,
    ),
  /序号重复/,
)
assert.throws(() => restoreOutline([['金额', '1', '', '0001', '-1']], cols), /无效/)
assert.throws(
  () =>
    restoreOutline(
      Array.from({ length: 98 }, (_, i) => ['分支', String(i + 1), i ? String(i) : '']),
      cols,
    ),
  /超过上限/,
)
if (process.argv.includes('--bytes')) process.stdout.write(Buffer.from(xlsx).toString('base64'))
else console.log('Excel multi-sheet structure, text safety, zero, missing, long notes and invalid trees OK')
if (process.argv.includes('--browser')) {
  const { build } = await import('esbuild')
  const { chromium } = await import('playwright-core')
  const js = await build({
    stdin: {
      contents: "export { readSource } from './import25.ts'; export { restoreOutline } from './excel28.ts';",
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'io',
  })
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    await page.route('**/*', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>离线工作簿测试</title>' }),
    )
    await page.goto('https://workbook.invalid/')
    await page.addScriptTag({ content: js.outputFiles[0].text })
    const pages = await page.evaluate(
      async (bytes) => {
        const file = new File([new Uint8Array(bytes)], 'sample.xlsx')
        const pages = []
        for (let i = 0; i < 3; i++) {
          const { rows, headers } = await io.readSource(file, i)
          pages.push(io.restoreOutline(rows, headers))
        }
        return pages
      },
      [...xlsx],
    )
    assert.equal(pages[0].length, 1)
    const first = pages[0][0].c[0]
    assert.equal(first.t, '=1+2')
    assert.equal(first.note.length, note.length)
    assert.ok(first.note === note)
    assert.deepEqual(first.product, product)
    assert.deepEqual(first.ad, ad)
    assert.deepEqual(first.metrics, metrics)
    assert.deepEqual(
      [first.task, first.owner, first.priority, first.progress, first.due],
      [false, '模拟人', 1, 0, '2026-12-19'],
    )
    assert.equal(first.c[0].t, '合计')
    assert.equal(first.c[0].progress, 100)
    assert.equal(pages[1][0].t, '画布二')
    assert.equal(pages[2][0].t, '单节点')
    console.log(
      'Browser round trip: all sheets, outline, product, formula, history, task, long note and ad fields OK',
    )
  } finally {
    await browser.close()
  }
}
