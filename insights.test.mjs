import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { seed, topic } from './data.ts'
const doc = seed()
const item = (name, spend, revenue, date, price) => ({
  ...topic(name),
  product: { price, cost: 32, shipping: 5 },
  ad: { spend, revenue },
  metrics: { date, clicks: 20, impressions: 100 },
})
const a = item('通勤杯甲', 300, 1200, '2026-01-02', 40)
const b = item('通勤杯乙', 100, 200, '2026-01-02', 50)
a.metrics.history = [{ date: '2025-12-31', spend: 200, revenue: 300 }]
doc.root = { ...topic('周推广', [a, b]), ad: { target: 3 } }
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(3500)
const pane = page.locator('.store25')
const click = (name) => pane.getByRole('button', { name, exact: true }).click()
const back = () => pane.getByTitle('返回电商工具').click()
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('tmgmind-2.9')).root)
try {
  await page.route(/^https?:/, (r) => {
    errors.push('unexpected network access')
    return r.abort()
  })
  await page.addInitScript((doc) => {
    if (localStorage.getItem('tmgmind-2.9')) return
    doc.root.c.forEach((node, i) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 48
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = i ? '#009980' : '#3475ff'
      ctx.fillRect(0, 0, 48, 48)
      node.pic = canvas.toDataURL()
      node.pw = 52
      node.ratio = 1
    })
    localStorage.setItem('tmgmind-2.9', JSON.stringify(doc))
  }, doc)
  await page.goto(pathToFileURL(process.argv[2] || 'dist/index.html').href)
  await click('趋势对比')
  await pane.locator('.cm-spark .vz-spark').waitFor()
  assert.equal(await pane.locator('.cm-trend strong').textContent(), '2.83')
  for (const [width, height] of [
    [1050, 690],
    [1366, 768],
    [1550, 900],
  ]) {
    await page.setViewportSize({ width, height })
    assert.equal(await pane.locator('.cm-shop').evaluate((n) => n.scrollWidth <= n.clientWidth + 1), true)
    await page.locator('.store25').screenshot({ path: 'verify/insights-' + width + '.png' })
  }
  await click('两日对比')
  assert.match(await pane.locator('.cm-trend').textContent(), /133.33%/)
  await back()
  await click('竞品对照')
  await click('主图并排对照')
  await pane.locator('.cm-wall').waitFor()
  assert.equal(await pane.locator('.cm-wall button').count(), 2)
  assert.equal(
    await pane.locator('.cm-wall img').evaluateAll(async (imgs) => {
      await Promise.all(imgs.map((i) => i.decode()))
      return imgs.filter((i) => i.naturalWidth === 48).length
    }),
    2,
  )
  await pane.locator('.cm-wall button').first().click()
  await pane.locator('label').filter({ hasText: '到手价' }).locator('input').first().fill('30')
  await click('保存并查看利润试算')
  assert.match(await pane.locator('.cm-calc').textContent(), /-¥7\.00/)
  await back()
  await click('节点公式')
  await click('点击率')
  await click('保存到当前节点')
  await page.locator('[data-node]').filter({ hasText: '点击率 20.00%' }).first().waitFor()
  await page.reload()
  await page.locator('[data-node]').filter({ hasText: '点击率 20.00%' }).first().waitFor()
  assert.equal((await state()).c[0].product.price, 30)
  await click('推广诊断')
  await click('生成诊断分支和待办')
  await page.locator('[data-node]').filter({ hasText: '优化待办' }).first().waitFor()
  assert.deepEqual(errors, [])
  console.log(
    '2.8 single-node and branch trends, history, comparison, price edits, formulas, recovery, diagnostics passed',
  )
} catch (e) {
  console.error(
    e.message.slice(0, 420),
    e.stack
      .split('\n')
      .filter((s) => s.includes('insights.test.mjs'))
      .join('\n')
      .slice(-220),
    errors.slice(0, 2),
  )
  process.exitCode = 1
} finally {
  await browser.close()
}
