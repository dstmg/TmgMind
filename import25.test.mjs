import assert from 'node:assert/strict'
import {
  readSource,
  rowsToTopics,
  markdownTopics,
  suggest,
  mapping,
  blankStats,
  withHeader,
} from './import25.ts'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { zipSync, strToU8 } from 'fflate'

const from = async (input, options) => {
  const source = await readSource(input)
  return rowsToTopics(source.rows, suggest(source.headers), options)
}
const indexed = await readSource(
  '查询条件,示例\n关键词,展现指数,平均出价,点击率(%),转化率(%)\n通勤,888,1.15,2,1',
)
assert.equal(indexed.headerAt, 1)
const indexRoles = suggest(indexed.headers)
assert.deepEqual(indexRoles, ['keyword', 'raw', 'raw', 'raw', 'raw'])
const ik = rowsToTopics(indexed.rows, indexRoles, { headers: indexed.headers })[0]
assert.match(ik.note, /展现指数 · 888/)
assert.ok(!ik.ad && !ik.metrics)
assert.deepEqual(suggest(['下单时间','老客指数','新客指数']),['date','raw','raw'])
const cards = await from(
  '\uFEFF类目,店铺,商品 ID,标题,展示价,人数原文,商品链接,主图,销量,单件成本,包装费,运费,单件推广费,平台费率,卖点\r\n通勤,甲店,000012345678901234,"杯,""A""","¥1,000.90","12人付款\n首屏",https://example.invalid/i,https://example.invalid/p.jpg,0,12.96,2,6,0,5%,轻\r\n,,000012345678901234,同一商品,22.3,,,,,,,,,,\r\n,,000001,杯 B,0,,,,,,,,,,\r\n文具,乙店,000009,纸笔,18.01,,,,,,,,,,',
  { merge: true },
)
assert.equal(cards.length, 2)
const group = cards[0].c[0]
assert.equal(group.t, '甲店')
assert.equal(group.c.length, 2)
const item = group.c[0]
assert.deepEqual(item.product, {
  sku: '000012345678901234',
  shop: '甲店',
  price: 1000.9,
  imageUrl: 'https://example.invalid/p.jpg',
  sales: 0,
  cost: 12.96,
  pack: 2,
  shipping: 6,
  promo: 0,
  fee: 5,
  point: '轻',
})
assert.equal(item.t, '杯,"A"')
assert.equal(item.note, '12人付款\n首屏')
assert.equal(group.c[1].product.price, 0)
assert.equal(cards[1].c[0].t, '乙店')
assert.equal((await from('平台\t商品 ID\t标题\t销量\n甲\t1\tA\t200+\n乙\t1\tB\t1.2万')).length, 2)
const separate = await from(
  '渠道\t商品ID\t商品\t花费\t成交金额\t目标投产比\n搜索\t001\tA\t10.45\t11.10\t3\n搜索\t001\tA\t0.05\t0\t3\n推荐\t001\tA\t12\t\t4',
)
assert.equal(separate[0].c.length, 2)
assert.deepEqual(separate[0].c[0].ad, { spend: 10.45, revenue: 11.1, target: 3 })
assert.deepEqual(separate[0].c[1].ad, { spend: 0.05, revenue: 0, target: 3 })
assert.equal(separate[1].c[0].ad.revenue, undefined)
const plan = await from('推广渠道\t花费\t成交金额\n搜索\t300\t1200\n推荐\t100\t200')
assert.deepEqual(
  plan.map((t) => [t.t, t.ad]),
  [
    ['搜索', { spend: 300, revenue: 1200 }],
    ['推荐', { spend: 100, revenue: 200 }],
  ],
)
assert.equal((await from('渠道,消耗,成交额\n搜索,12,40\n搜索,9,0'))[0].c.length, 2)
assert.equal((await from('词组,关键词\n场景词,车载\n,通勤\n,通勤'))[0].c.length, 2)
const tower = await from('一级分类,二级分类,商品标题\n服饰,上装,卫衣\n,,衬衫\n箱包,,手提袋')
assert.equal(tower[0].c[0].c.length, 2)
assert.equal(tower[1].c[0].t, '手提袋')
const product = {
  schema: 2,
  keyword: '杯',
  capturedAt: '2026-01-01T00:00:00Z',
  products: [
    {
      id: '0012',
      shop: '甲',
      title: 'A',
      price: 29.99,
      salesText: '9人收货',
      imageUrl: 'https://example.invalid/1.jpg',
    },
  ],
}
const backup = await from(
  JSON.stringify({ format: 'journey-1', samples: [product, product], prefs: { private: 'excluded' } }),
)
assert.equal(backup[0].c.length, 2)
assert.doesNotMatch(JSON.stringify(backup), /excluded/)
assert.equal(backup[0].c[0].c[0].c[0].product.sales, undefined)
assert.equal((await from(JSON.stringify(product)))[0].c[0].c[0].product.price, 29.99)
const monitor = {
  items: { '001': { title: '杯', snaps: [{ t: 5, price: 18 }] } },
  stores: {
    b: {
      name: '乙店',
      products: {
        '001': {
          title: '杯',
          snaps: [
            { t: 7, price: 20 },
            { t: 6, price: 19 },
          ],
        },
      },
    },
  },
  groups: {},
}
for (const input of [monitor, { format: 'tbmon-backup', version: 1, data: monitor }]) {
  const [shop] = await from(new File([JSON.stringify(input)], 'mock.json'))
  assert.equal(shop.t, '乙店')
  assert.equal(shop.c[0].product.price, 20)
  assert.equal(shop.c[0].product.sku, '001')
}
const md = markdownTopics(
  '# **计划**\n正文\n## 筹备\n- [ ] [样品](https://example.invalid/go)\n  - 复核\n- [x] 完成\n> 说明\n## 上市\n1. 预热\n2. 售后',
)
assert.equal(md[0].t, '计划')
assert.deepEqual(md[0].runs, [{ start: 0, end: 2, bold: true }])
assert.deepEqual(markdownTopics('- 任务 **今天** 与 *明天*')[0].runs, [
  { start: 3, end: 5, bold: true },
  { start: 8, end: 10, italic: true },
])
assert.equal(markdownTopics('-1.5%')[0].t, '-1.5%')
assert.equal(md[0].note, '正文')
assert.equal(md[0].c[0].c[0].url, 'https://example.invalid/go')
assert.equal(md[0].c[0].c[0].task, false)
assert.equal(md[0].c[0].c[0].c[0].t, '复核')
assert.equal(md[0].c[0].c[1].task, true)
assert.equal(md[0].c[0].c[1].note, '说明')
assert.equal(md[0].c[1].c.length, 2)
assert.equal(markdownTopics('父\n\t甲\n\t乙\n子')[0].c.length, 2)
assert.equal(markdownTopics('\x60\x60\x60markdown\n# 标题\n- 任务\n\x60\x60\x60')[0].t, '标题')
assert.equal((await from('标题,链接\nA,javascript:alert(1)'))[0].url, undefined)
await assert.rejects(readSource('a,b\n"broken,1'), /双引号/)
await assert.rejects(readSource(new File(['not xlsx'], 'legacy.xls')), /xlsx/)
await assert.rejects(from('标题,金额,花费\nfoo,6,-5'), /非负/)
await assert.rejects(from('标题,商品 ID\nfoo,2.11e+18'), /科学计数法/)
await assert.rejects(from('标题,售价\nfoo,=1+1'), /非负/)
assert.throws(() => markdownTopics('x'.repeat(10001)), /过长/)
assert.throws(() => rowsToTopics(new Array(6501).fill(['x']), ['title']), /6500/)
const overview = await readSource(
  '报表说明\n导出日期，周一\n计划名称\t总花费(元)\t交易额(元)\n搜索\t100\t500\n推荐\t200\t700\n合计\t300\t1200',
)
assert.equal(overview.headerAt, 2)
assert.equal(overview.rows.length, 3)
assert.equal(withHeader(overview, -1).rows.length, 6)
assert.equal(withHeader(overview, 1).rows.length, 4)
const stats = blankStats()
const plans = rowsToTopics(overview.rows, suggest(overview.headers), { stats })
assert.equal(plans.length, 2)
assert.equal(stats.totals, 1)
assert.equal(
  plans.reduce((s, x) => s + x.ad.spend, 0),
  300,
)
assert.equal(
  plans.reduce((s, x) => s + x.ad.revenue, 0),
  1200,
)
assert.equal(rowsToTopics(overview.rows, suggest(overview.headers), { totals: true }).length, 3)
const paid1 = (await from('计划名称,推广花费,归因成交金额,支付金额\nA,100,300,1200'))[0]
const paid2 = (await from('计划名称,推广花费,支付金额,归因成交金额\nA,100,1200,300'))[0]
assert.equal(paid1.ad.revenue, 300)
assert.equal(paid1.metrics.paid, 1200)
assert.deepEqual(paid2.ad, paid1.ad)
assert.deepEqual(paid2.metrics, paid1.metrics)
assert.throws(() => rowsToTopics([['A', '20', '40']], ['title', 'spend', 'spend']), /冲突/)
assert.deepEqual(mapping(['商品ID', '商品货号', '货号', '规格编码']).roles, ['sku', 'raw', 'raw', 'raw'])
assert.deepEqual(mapping(['关键词', 'ID', 'ID']).roles, ['keyword', 'raw', 'raw'])
const repeat = await from(
  '商品ID,商品名称,货号,价格\n11,通勤杯,same,50\n11,通勤杯,same,40\n23,通勤杯,same,60',
)
assert.equal(repeat.length, 3)
assert.deepEqual(
  repeat.map((t) => t.product.sku),
  ['11', '11', '23'],
)
const words = await from('日期,相关搜索词,点击量,展现量\n2026/12/19,保温杯,5,100\n2026/12/19,通勤杯,20,200')
assert.equal(words[0].c.length, 2)
assert.deepEqual(words[0].c[1].metrics, { date: '2026-12-19', clicks: 20, impressions: 200 })
const buckets = await from('日期,类目名称,成交件数\n2026-12-19,家居,100~200\n2026-12-19,数码,10~20万')
assert.deepEqual(
  buckets[0].c.map((t) => t.t),
  ['家居', '数码'],
)
assert.match(buckets[0].c[0].note, /100~200/)
assert.equal(buckets[0].c[0].product?.sales, undefined)
assert.equal((await from('商品信息,SKU,销量\n手提杯,,1.5万'))[0].product.sales, 15000)
assert.equal((await from('关键词,花费,曝光量\n甲,未公开,100'))[0].metrics.impressions, 100)
console.log(
  'Multi-row headers, payment attribution, totals, duplicate mappings, same-ID rows and daily metrics OK',
)
console.log('Table/TSV/CSV, Markdown, plugin adapters, numeric accuracy and guardrails OK')

// Verify the browser-only OOXML reader with a local synthetic workbook and no network requests.
const js = await build({
  entryPoints: ['import25.ts'],
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  globalName: 'io',
})
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  await page.route('**/*', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="zh-CN"></html>' }),
  )
  await page.goto('https://import-test.invalid/')
  await page.addScriptTag({ content: js.outputFiles[0].text })
  const xlsx = (sheet, extra = {}) =>
    Array.from(
      zipSync({
        'xl/workbook.xml': strToU8(
          '<workbook xmlns:r="r"><sheets><sheet name="数据" r:id="rId2"/><sheet name="其他" r:id="rId1"/></sheets></workbook>',
        ),
        'xl/_rels/workbook.xml.rels': strToU8(
          '<Relationships><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
        ),
        'xl/worksheets/sheet1.xml': strToU8('<worksheet><sheetData/></worksheet>'),
        'xl/worksheets/sheet2.xml': strToU8(sheet),
        'xl/styles.xml': strToU8(
          '<styleSheet><numFmts><numFmt numFmtId="168" formatCode="000000"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="168"/></cellXfs></styleSheet>',
        ),
        'xl/sharedStrings.xml': strToU8(
          '<sst><si><t>商品 ID</t></si><si><r><t>通勤</t></r><r><t>杯</t></r></si></sst>',
        ),
        ...extra,
      }),
    )
  const importFile = (bytes) =>
    page.evaluate(async (b) => {
      const data = await io.readSource(new File([new Uint8Array(b)], '模拟.xlsx'))
      return {
        notice: data.notice,
        rows: data.rows,
        topics: io.rowsToTopics(data.rows, io.suggest(data.headers)),
      }
    }, bytes)
  const sheet =
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>商品名称</t></is></c><c r="D1" t="inlineStr"><is><t>页面展示价</t></is></c></row><row><c r="A2" s="1"><v>16</v></c><c r="B2" t="s"><v>1</v></c><c r="D2"><f>5*2</f><v>10</v></c></row></sheetData></worksheet>'
  const result = await importFile(xlsx(sheet))
  assert.deepEqual(result.rows, [['000016', '通勤杯', '', '10']])
  assert.equal(result.topics[0].product.price, 10)
  assert.match(result.notice, /缓存|保存/)
  const percent = await importFile(
    xlsx(
      sheet
        .replace('页面展示价', '平台费率')
        .replace('<c r="D2"><f>5*2</f><v>10</v>', '<c r="D2" s="1"><v>0.035</v>'),
      {
        'xl/styles.xml': strToU8(
          '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="10"/></cellXfs></styleSheet>',
        ),
      },
    ),
  )
  assert.equal(percent.topics[0].product.fee, 3.5)
  const second = await page.evaluate(
    async (bytes) => {
      const info = await io.readSource(new File([new Uint8Array(bytes)], 'demo.xlsx'), 1)
      return { names: info.sheetNames, rows: info.rows }
    },
    xlsx(sheet, {
      'xl/_rels/workbook.xml.rels': strToU8(
        '<Relationships><Relationship Id="rId2" Target="worksheets/sheet2.xml"/><Relationship Id="rId1" Target="/xl/worksheets/sheet1.xml"/></Relationships>',
      ),
      'xl/worksheets/sheet1.xml': strToU8(
        '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>日期</t></is></c></row><row r="2"><c r="A2" s="1"><v>45292</v></c></row></sheetData></worksheet>',
      ),
      'xl/styles.xml': strToU8(
        '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>',
      ),
    }),
  )
  assert.deepEqual(second, { names: ['数据', '其他'], rows: [['2024-01-01']] })
  await assert.rejects(importFile(xlsx('<!DOCTYPE x>' + sheet)), /声明/)
  await assert.rejects(importFile(xlsx(sheet.replace('D2', 'XFD2'))), /96/)
  console.log(
    'XLSX first sheet, nonconsecutive references, shared/inline strings, padded IDs, cached formula and limits OK',
  )
} finally {
  await browser.close()
}
