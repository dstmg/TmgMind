import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('verify', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
page.setDefaultTimeout(4000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (r) => {
  if (r.url().startsWith('http')) errors.push(r.url())
})
const state = async () => {
  await page.waitForTimeout(380)
  return page.evaluate(() => JSON.parse(localStorage.getItem('tmgmind-2.9')))
}
const click = async (t) => page.getByText(t, { exact: true }).first().click()
const entry = (t) => page.locator('.store25').getByRole('button', { name: t, exact: true }).click()
const snap = (name) => page.screenshot({ path: 'verify/' + name + '.png' })
const back = () => page.getByTitle('返回电商工具').click()
const tree = (n) => [n, ...n.c.flatMap(tree)]
const topic = (t) => page.locator('[data-node]').filter({ hasText: t }).first()
const done = async () => {
  await page.locator('.imp-summary').waitFor()
  await page.locator('.imp-bottom').getByText('新建画布').click()
  await click('确认导入')
  await page.locator('.imp').waitFor({ state: 'detached' })
}
const field = (label, s) =>
  page.locator('.store25 label').filter({ hasText: label }).locator('input').first().fill(s)
try {
  await page.goto(pathToFileURL(process.argv[2] || 'dist/index.html').href)
  await entry('Excel 表格')
  await click('试用示例')
  await page.locator('.imp-summary').waitFor()
  await page.locator('.imp-cols select').first().click()
  await page.locator('.yz-pop').waitFor()
  await snap('import')
  await page.keyboard.press('Escape')
  await page.locator('.yz-pop').waitFor({ state: 'detached' })
  await done()
  await topic('投产比 3.50').waitFor()
  let d = await state()
  assert.equal(tree(d.root).filter((t) => t.ad).length, 2)
  assert.equal(d.pages.length, 1)
  await snap('ad')
  await entry('推广投产')
  await field('目标投产比', '4')
  await page.locator('.store25 .cm-primary').click()
  await back()
  await entry('AI 文本')
  await click('试用示例')
  await done()
  d = await state()
  assert.equal(d.root.t, '通勤杯上新')
  assert.deepEqual(
    tree(d.root)
      .filter((t) => t.task != null)
      .map((t) => t.task),
    [false, true],
  )
  console.log('Excel preview, weighted ad total, Markdown tasks OK')
  for (const [file, sku, price] of [
    ['shop', '000009', 39],
    ['search', '000123456789012345', 79],
  ]) {
    await entry('插件数据')
    await page.locator('.imp input[type=file]').setInputFiles('tests/' + file + '-fixture.json')
    await done()
    d = await state()
    const items = tree(d.root).filter((t) => t.product)
    assert.equal(items.length, 2)
    assert.equal(items.find((t) => t.product.sku === sku)?.product.price, price)
  }
  await entry('竞品对照')
  await page.getByText('展开对照表', { exact: false }).first().click()
  await page.locator('dialog[open]').waitFor()
  await page.setViewportSize({ width: 1050, height: 690 })
  await snap('comparison')
  await page.locator('dialog[open] .cm-primary').click()
  await page.locator('dialog[open]').waitFor({ state: 'detached' })
  const next = await state()
  assert.ok(tree(next.root).length > tree(d.root).length)
  await back()
  await topic('模拟通勤杯 A').click()
  await entry('商品卡片')
  await field('核心卖点', '横放防漏')
  await page.locator('.store25 .cm-primary').click()
  await back()
  await entry('利润试算')
  await field('商品成本', '40')
  await field('推广费', '9')
  await field('平台费率', '5')
  await field('到手价 B', '69')
  await snap('profit')
  await page.locator('.store25 .cm-primary').click()
  await topic('26.05').waitFor()
  await page.reload()
  await topic('26.05').waitFor()
  const product = tree((await state()).root).find((t) => t.product?.sku === '000123456789012345')
  assert.equal(product.product.point, '横放防漏')
  assert.equal(product.product.fee, 5)
  assert.equal(product.product.promo, 9)
  console.log('Two local plugin backups, comparison, product card, profit and reload OK')
  assert.deepEqual(errors, [])
} catch (e) {
  await snap('commerce-error')
  console.error(
    e.message.slice(0, 430),
    e.stack
      ?.split('\n')
      .filter((x) => x.includes('commerce-flow'))
      .join('\n')
      .slice(-260),
    errors.slice(0, 2),
  )
  process.exitCode = 1
} finally {
  await browser.close()
}
