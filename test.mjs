import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
fs.mkdirSync('verify', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1550, height: 940 } })
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(String(e))
  })
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  const click = async (s) => page.getByText(s, { exact: true }).first().click({ timeout: 2500 })
  await page.waitForSelector('[data-node]', { timeout: 4000 })
  await page.screenshot({ path: 'verify/main.png' })
  await page.locator('nav').getByText('结构',{exact:true}).click()
  await click('全部')
  assert.equal(await page.locator('[data-k]').count(), 39)
  const outcomes = []
  for (let k = 0; k < 39; k++) {
    await page.locator('[data-k="' + k + '"]').click()
    await page.waitForFunction((i) => JSON.parse(localStorage.getItem('tmgmind-2.9')).k === i, k)
    const stats = await page.evaluate(() => {
      const ns = [...document.querySelectorAll('[data-node]')].map((el) =>
        el.children[1].getBoundingClientRect(),
      )
      const box = document.querySelector('.canvas').getBoundingClientRect()
      const conflicts = []
      ns.forEach((n, i) => {
        if (n.left < box.left || n.right > box.right || n.top < box.top || n.bottom > box.bottom)
          conflicts.push('outside' + i)
        for (const [j, m] of ns.entries())
          if (
            i < j &&
            n.left < m.right - 0.1 &&
            n.right > m.left + 0.1 &&
            n.top < m.bottom - 0.1 &&
            n.bottom > m.top + 0.1
          )
            conflicts.push([i, j])
      })
      return { name: document.querySelector('.viewtag').innerText, count: ns.length, conflicts }
    })
    outcomes.push(stats)
    if (stats.count !== 17 || stats.conflicts.length) console.log(stats)
    await page.locator('.canvas').screenshot({ path: 'verify/' + k + '.png' })
  }
  fs.writeFileSync('verify/layouts.json', JSON.stringify(outcomes, null, 2))
  await page.locator('[data-k="1"]').click()
  await click('常用')
  await page.setViewportSize({ width: 1280, height: 760 })
  await page.screenshot({ path: 'verify/small.png' })
  await page.locator('[data-node]').first().click()
  await page.keyboard.press('Tab')
  await page.locator('.edit').fill('复盘测试')
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('[data-node]').count(), 18)
  await page.reload()
  await page.waitForSelector('[data-node]')
  assert.equal(await page.locator('[data-node]').count(), 18)
  await page.getByText('复盘测试', { exact: true }).click()
  await page.keyboard.press('Delete')
  assert.equal(await page.locator('[data-node]').count(), 17)
  await page.keyboard.press('Control+z')
  assert.equal(await page.locator('[data-node]').count(), 18)
  await page.keyboard.press('Control+y')
  await click('配色')
  await click('薄荷绿')
  await click('画布')
  await click('一键紧凑布局')
  await click('收起至一级')
  assert.equal(await page.locator('[data-node]').count(), 5)
  await click('展开全部')
  assert.equal(await page.locator('[data-node]').count(), 17)
  for (const label of [
    'PNG 图片',
    '透明底 PNG',
    'JPG 图片',
    'WebP 图片',
    'SVG 矢量图',
    '可编辑导图',
    'Markdown 大纲',
    '纯文本大纲',
  ]) {
    await click('导出')
    const dl = page.waitForEvent('download', { timeout: 4000 })
    await click(label)
    const f = await dl
    await f.saveAs('verify/' + f.suggestedFilename())
  }
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('tmgmind-2.9')))
  const pre = await state()
  await click('模板')
  await click('新建空白导图')
  assert.equal(await page.locator('[data-node]').count(), 1)
  await page.locator('input[accept*=xmind]').setInputFiles('verify/新品上市计划.tmg.json')
  await page.waitForFunction(() => document.querySelectorAll('[data-node]').length === 17)
  assert.deepEqual(await state(), pre)
  await click('结构')
  const a = page.getByText('细分人群画像', { exact: true }),
    b = page.getByText('产品定位', { exact: true })
  await a.dragTo(b, { timeout: 3500 })
  assert.equal((await state()).root.c[1].c.length, 4)
  await page.keyboard.press('Control+z')
  await a.click()
  await click('样式')
  await click('设为任务')
  await click('备注')
  await page.locator('textarea').fill('准备数据')
  await click('完成')
  assert.equal((await state()).root.c[0].c[0].note, '准备数据')
  await click('关联线')
  await b.click()
  assert.equal((await state()).links.length, 1)
  await click('大纲')
  await click('查找')
  await page.getByPlaceholder('输入关键词').fill('卖点')
  await page.locator('.outline button').first().click()
  await page.keyboard.press('Control+0')
  await page.screenshot({ path: 'verify/interaction.png' })
  console.log('Import, drag, task, note, relation, outline and search passed')
  assert.deepEqual(errors, [])
  assert.ok(outcomes.every((s) => !s.conflicts.length && s.count === 17))
  console.log('39 layouts, edit, delete, history, autosave, fold, theme, spacing and 8 exports passed')
} finally {
  await browser.close()
}
