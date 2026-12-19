import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import { planRefresh } from './workflow28.ts'
mkdirSync('verify', { recursive: true })
const t = (id, title, c = []) => ({ id, t: title, c })
const prod = (id, sku, date, price) => ({
  ...t(id, '旅行杯'),
  product: { sku, price },
  metrics: { date },
  ad: { spend: 10, revenue: 50 },
})
const sample = prod('a', '0001', '2026-12-01', 40)
const old = {
  ...sample,
  note: '保留',
  metrics: { ...sample.metrics, formula: 'clicks/impressions', clicks: 50, impressions: 500 },
}
const later = prod('b', '0001', '2026-12-02', 35)
const plan = planRefresh(old, [later], '新一期')
assert.equal(plan.changes, 1)
assert.equal(plan.root.note, old.note)
assert.equal(plan.root.metrics.history[0].price, 40)
assert.equal(plan.root.metrics.clicks, undefined)
assert.equal(plan.root.metrics.formula, old.metrics.formula)
assert.equal(planRefresh(old, [later, later], '').changes, 0)
assert.equal(planRefresh(later, [old], '').stale, 1)
const dated = planRefresh(t('date', '2026-12-01', [old]), [later], '新一天')
assert.equal(dated.root.t, '2026-12-02')
assert.equal(dated.root.c[0].t, old.t)
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
page.setDefaultTimeout(3800)
const error = []
page.on('pageerror', (e) => error.push(e.message))
page.on('request', (r) => {
  if (r.url().startsWith('http')) error.push('network')
})
const click = async (name) => page.getByText(name, { exact: true }).first().click()
const press = (k) => page.keyboard.press(k)
const shot = async (n) => {
  await page.waitForTimeout(140)
  await page.screenshot({ path: 'verify/' + n + '.png' })
}
const state = async () => {
  await page.waitForTimeout(180)
  return page.evaluate(() => JSON.parse(localStorage.getItem('tmgmind-2.9')))
}
const node = (id) => page.locator('[data-node="' + id + '"]')
const openFile = async (obj) => {
  await page
    .locator('input[accept*="xmind"]')
    .setInputFiles({
      name: '验证.tmg.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(obj)),
    })
  await node(obj.root.id).waitFor()
}
const openData = async (s) => {
  await page.locator('.store25').getByRole('button', { name: 'Excel 表格', exact: true }).click()
  await page.locator('.imp textarea').fill(s)
  await click('预览内容')
  await page.locator('.imp-summary').waitFor()
}
const trace = async (msg) => console.log('PASS', msg)
try {
  await page.goto(pathToFileURL(process.argv[2] || 'dist/index.html').href)
  await page.locator('[data-node]').first().waitFor()
  const original = await state()
  const branch = original.root.c[0]
  await node(branch.id).click()
  await click('更多')
  await click('聚焦此分支')
  await page.locator('.scope25').waitFor()
  await press('Enter')
  await page.locator('.rich-editor').waitFor()
  await press('Escape')
  await press('Control+z')
  assert.equal((await state()).root.c.length, 4)
  await press('F8')
  await page.locator('.deck28').waitFor()
  await press('ArrowRight')
  await shot('presentation28')
  assert.match(await page.locator('.deck-foot28').textContent(), /2\s*\/\s*5/)
  await press('Escape')
  await page.locator('.deck28').waitFor({ state: 'detached' })
  await trace('scope Enter/Escape, undo and presentation')
  const long = '记'.repeat(4500) + '保留尾部'
  const doc = {
    ...original,
    root: t('r', '工作清单', [
      { ...t('g', '第一组', [t('a', '备选A'), t('b', '备选B')]), note: long },
      t('d', '其它'),
    ]),
    links: [['a', 'b', { title: '内部关联', width: 3, color: '#aa5522' }]],
    title: '计划表',
    pages: [{ title: '第二张', root: t('r2', '复盘', [t('z', '结论')]), links: [], k: 0, index: 1 }],
  }
  await openFile(doc)
  await node('g').click()
  await click('备注')
  await page.locator('.dialog').getByText('完成', { exact: true }).click()
  assert.equal((await state()).root.c[0].note, long)
  await press('Control+x')
  await node('d').click()
  await click('更多')
  await page.locator('.float button').filter({ hasText: '粘贴分支' }).first().click()
  let d = await state()
  assert.equal(d.links[0][2].title, '内部关联')
  assert.equal(d.root.c[0].c[0].note, long)
  await page.reload()
  await node('g').waitFor()
  assert.equal((await state()).root.c[0].c[0].note, long)
  await node('a').click()
  await node('b').click({ modifiers: ['Control'] })
  await page.getByTitle('加粗所选节点').click()
  assert.ok((await state()).root.c[0].c[0].c.every((v) => v.bold))
  await press('Control+c')
  await page.locator('.pages').getByText('第二张').click()
  await node('z').click()
  await click('更多')
  await page.locator('.float button').filter({ hasText: '粘贴分支' }).first().click()
  d = await state()
  assert.equal(d.root.c[0].c.length, 2)
  assert.deepEqual(
    d.links[0].slice(0, 2),
    d.root.c[0].c.map((n) => n.id),
  )
  assert.equal(d.links[0][2].width, 3)
  await trace('long note, cut branch links, cross-sheet batch copy and style')
  await node('z').click()
  await page.locator('.quick28').getByTitle('设置节点跳转').click()
  await page.locator('.modal28').getByText('备选A', { exact: true }).first().click()
  await click('保存跳转')
  await page.locator('.quick28').getByTitle('跳转到目标节点').click()
  await node('g').waitFor()
  await click('更多')
  await click('历史版本')
  await page.locator('.modal28').getByText('保存当前版本').click()
  await shot('versions28')
  await page.locator('.modal28').getByText('关闭', { exact: true }).click()
  await node('g').click()
  await press('Delete')
  await node('g').waitFor({ state: 'detached' })
  await page.reload()
  await node('d').waitFor()
  await click('更多')
  await click('历史版本')
  await page.locator('.ver28').first().getByText('恢复', { exact: true }).click()
  await click('确认恢复')
  await node('g').waitFor()
  assert.equal((await state()).links[0][2].title, '内部关联')
  await trace('cross-page jump, history after reload')
  await openFile({ ...original, root: t('sr', '新品', [old]), links: [] })
  await openData(
    '日期\t商品ID\t商品名称\t到手价\t花费\t归因成交额\n2026-12-02\t0001\t商品改名\t35\t100\t300\n合计\t\t\t\t100\t300',
  )
  await click('刷新数据')
  await page.locator('.modal28').waitFor()
  await shot('refresh28')
  await click('确认刷新')
  const updated = (await state()).root.c[0]
  assert.equal(updated.note, '保留')
  assert.equal(updated.t, old.t)
  assert.equal(updated.product.price, 35)
  assert.equal(updated.metrics.history.at(-1).price, 40)
  assert.equal(updated.ad.revenue, 300)
  await page.reload()
  await node('sr').waitFor()
  assert.equal((await state()).root.c[0].metrics.history.at(-1).price, 40)
  const dl = page.waitForEvent('download')
  await click('导出')
  await page.locator('.float').getByText('Excel 表格', { exact: true }).click()
  const file = await dl
  assert.ok(file.suggestedFilename().endsWith('.xlsx'))
  await trace('refresh, reload with history, Excel download')
  assert.deepEqual(error, [])
} catch (e) {
  await shot('err28')
  console.error(
    e.message.slice(0, 420),
    e.stack
      ?.split('\n')
      .filter((s) => s.includes('workspace28.test'))
      .join('\n')
      .slice(-235),
    error.slice(0, 2),
  )
  process.exitCode = 1
} finally {
  await browser.close()
}
