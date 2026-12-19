import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { strToU8, zipSync } from 'fflate'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('verify', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const issues = []
p.on('pageerror', (e) => issues.push(e.message))
p.on('request', (e) => {
  if (e.url().startsWith('http')) issues.push(e.url())
})
p.setDefaultTimeout(3500)
const open = () => p.locator('.store25').getByRole('button', { name: 'Excel 表格', exact: true }).click()
const el = (s) => p.locator('.imp ' + s)
const button = (t) => p.locator('.imp').getByRole('button', { name: t, exact: true }).click()
const close = () => p.getByTitle('关闭导入').click()
const text = async (s) => {
  await el('textarea').fill(s)
  await button('预览内容')
}
const col = (i) => el('.imp-cols select').nth(i)
const source =
  '来源说明\n计划名称\t总花费(元)\t交易额(元)\t支付金额\n搜索\t100\t500\t1200\n推荐\t200\t700\t1000\n合计\t300\t1200\t2200'
const xml = (rows) =>
  strToU8(
    '<worksheet><sheetData>' +
      rows
        .map(
          (row, i) =>
            '<row r="' +
            (i + 1) +
            '">' +
            row.map((v) => '<c t="inlineStr"><is><t>' + v + '</t></is></c>').join('') +
            '</row>',
        )
        .join('') +
      '</sheetData></worksheet>',
  )
const buffer = Buffer.from(
  zipSync({
    'xl/workbook.xml': strToU8(
      '<workbook xmlns:r="r"><sheets><sheet name="空白" r:id="rId1"/><sheet name="推广明细" r:id="rId2"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
    ),
    'xl/worksheets/sheet1.xml': xml([]),
    'xl/worksheets/sheet2.xml': xml(source.split('\n').map((s) => s.split('\t'))),
  }),
)
try {
  await p.goto(pathToFileURL(process.argv[2] || 'dist/index.html').href)
  await open()
  await el('input[type=file]').setInputFiles({
    buffer,
    name: '模拟推广.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  await el('[role=alert]').waitFor()
  await el('select[aria-label=工作表]').click()
  await p.locator('.yz-pop').getByText('推广明细', { exact: true }).click()
  await el('.imp-summary').waitFor()
  assert.equal(await el('select[aria-label=表头行]').inputValue(), '1')
  assert.match(await el('.imp-totals').textContent(), /300\.00.*1,200\.00.*4\.00/)
  const check = el('.imp-check').filter({ hasText: '合计' }).locator('input')
  await check.click()
  assert.match(await el('.imp-totals').textContent(), /600\.00.*2,400\.00/)
  await check.click()
  for (const width of [1366, 1050, 620]) {
    await p.setViewportSize({ width, height: width > 1200 ? 768 : 680 })
    await p.screenshot({ path: 'verify/import28-' + width + '.png' })
    assert(
      await el('.imp-box').evaluate((x) => {
        const b = x.getBoundingClientRect()
        return (
          b.left >= 0 &&
          b.top >= 0 &&
          b.right <= innerWidth &&
          b.bottom <= innerHeight &&
          x.scrollWidth <= x.clientWidth + 2
        )
      }),
    )
  }
  await p.setViewportSize({ width: 1366, height: 768 })
  await col(3).selectOption('revenue', { force: true })
  await el('[role=alert]').waitFor()
  assert(await el('.imp-bottom .blue').isDisabled())
  await col(3).selectOption('note', { force: true })
  await button('新建画布')
  await button('确认导入')
  await p.locator('[data-node]').filter({ hasText: '投产比 4.00' }).first().waitFor()
  await open()
  await text(source)
  await el('.imp-summary').waitFor()
  assert.equal(await col(3).inputValue(), 'note')
  await button('恢复自动识别')
  assert.equal(await col(3).inputValue(), 'paid')
  await el('select[aria-label=表头行]').selectOption('0', { force: true })
  assert.equal(await el('select[aria-label=表头行]').inputValue(), '0')
  await close()
  await open()
  await text('商品名称\t花费\t成交金额')
  await el('[role=alert]').waitFor()
  assert.match(await el('[role=alert]').textContent(), /没有明细/)
  assert(await el('.imp-bottom .blue').isDisabled())
  assert.deepEqual(issues, [])
  console.log(
    'PASS 2.8 empty sheet recovery, header/sheet selection, reconciliation, duplicate blocking, cached roles, responsive import',
  )
} catch (e) {
  await p.screenshot({ path: 'verify/import28-error.png' })
  console.error(
    e.message.slice(0, 350),
    e.stack
      .split('\n')
      .filter((x) => x.includes('import-ui28'))
      .at(-1)
      ?.slice(-75),
  )
  process.exitCode = 1
} finally {
  await browser.close()
}
