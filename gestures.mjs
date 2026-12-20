import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
page.setDefaultTimeout(4000)
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
const text = (t) => page.getByText(t, { exact: true }).first()
const click = async (t) => text(t).click()
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('tmgmind-2.9')))
const root = page.locator('[data-node]').first()
const drag = async (x, y, dx, dy) => {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 10 })
  await page.mouse.up()
}
const center = async (loc) => {
  const b = await loc.boundingBox()
  return [b.x + b.width / 2, b.y + b.height / 2]
}
async function checkPan(pt, right = false) {
  const [x, y] = await center(root)
  if (right) {
    await page.mouse.move(...pt)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(pt[0] + 60, pt[1] + 35, { steps: 10 })
    await page.mouse.up({ button: 'right' })
    assert.equal(await page.locator('.canvas .float').count(), 0)
  } else await drag(...pt, 60, 35)
  const [X, Y] = await center(root)
  assert(Math.abs(X - x - 60) < 2 && Math.abs(Y - y - 35) < 2, 'panning ' + [X - x, Y - y])
  await page.keyboard.press('Control+0')
}
try {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await page.waitForSelector('[data-node]')
  await page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))),
  )
  await page.locator('nav').getByText('结构',{exact:true}).click()
  await page.waitForTimeout(110)
  await checkPan([490, 187], true)
  await checkPan(await center(root))
  await page.getByRole('button', { name: '平移', exact: true }).click()
  await checkPan(await center(text('市场调研')))
  await page.getByRole('button', { name: '框选', exact: true }).click()
  await page.keyboard.down('Space')
  await checkPanNoFit()
  async function checkPanNoFit() {
    const [x, y] = await center(root)
    await drag(...(await center(text('产品定位'))), 33, 19)
    const [X, Y] = await center(root)
    assert(Math.abs(X - x - 33) < 2 && Math.abs(Y - y - 19) < 2)
  }
  await page.keyboard.up('Space')
  await page.keyboard.press('Control+0')
  console.log('panning verified')
  await click('关联线')
  await click('市场调研')
  await click('产品定位')
  assert.equal((await state()).links.length, 1)
  const path = page.locator('[data-rel] path.hit')
  const loc = await path.evaluate((el) => {
    const p = el.getPointAtLength(el.getTotalLength() / 2).matrixTransform(el.getScreenCTM())
    return [p.x, p.y]
  })
  await page.mouse.click(...loc)
  await page.getByPlaceholder('关联线名称').fill('调研结论')
  await drag(...(await center(page.locator('[data-rel] circle'))), 55, -32)
  assert((await state()).links[0][2].offsetX > 30)
  await page.screenshot({ path: 'verify/link.png' })
  await page.getByTitle('删除关联线').click()
  assert.equal((await state()).links.length, 0)
  await page.keyboard.press('Control+z')
  console.log('relation creation, hit, title, bend, delete, undo verified')
  await page.mouse.dblclick(405, 163)
  await page.locator('.edit').fill('待办清单')
  await page.keyboard.press('Enter')
  const before = (await state()).root.c.at(-1).float
  await drag(...(await center(text('待办清单'))), 140, -10)
  assert((await state()).root.c.at(-1).float.x > before.x + 120)
  await click('待办清单')
  await click('插入')
  const chooser = page.waitForEvent('filechooser')
  await page.locator('.insert').getByText('插入图片').click()
  const input = await chooser
  await input.setFiles('verify/16.png')
  await page.waitForSelector('[data-node] image')
  await page.locator('[data-node] image').dblclick()
  await page.waitForSelector('.picture img')
  await page.keyboard.press('Escape')
  await drag(...(await center(page.locator('[data-resize]'))), -72, 0)
  assert((await state()).root.c.at(-1).pw < 140)
  await page.getByTitle('六边形', { exact: true }).click()
  await click('竖排')
  assert((await state()).root.c.at(-1).vertical)
  await click('竖排')
  await page.getByTitle('小地图', { exact: true }).click()
  await page.waitForSelector('.minimap svg')
  await page.getByTitle('小地图', { exact: true }).click()
  await page.keyboard.press('Control+0')
  await page.locator('.toast').waitFor({ state: 'hidden' })
  await page.screenshot({ path: 'verify/details.png' })
  await click('细分人群画像')
  await text('用户需求分析').click({ modifiers: ['Control'] })
  await page.locator('.tools').getByText('外框').click()
  await page.locator('.dialog textarea').fill('调研维度')
  await click('完成')
  assert.equal(await page.locator('[data-boundary]').count(), 1)
  await click('核心卖点提炼')
  await text('差异化策略').click({ modifiers: ['Control'] })
  await click('插入')
  await page.locator('.insert').getByText('概要').click()
  await page.locator('.edit').fill('卖点与定价')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Control+0')
  await page.screenshot({ path: 'verify/group.png' })
  assert.equal((await state()).root.c[1].c.at(-1).summaryRange, '(0,2)')
  console.log('floating topics, images and style verified')
  await page.locator('.logo').click()
  await click('新建画布')
  assert.equal(await page.locator('.pages button').count(), 2)
  await page.locator('.pages button').first().click()
  for (const label of ['XMind 导图', 'XMind 8 兼容版']) {
    await click('导出')
    const dl = page.waitForEvent('download')
    await click(label)
    const filename = 'verify/' + label + '.xmind'
    await (await dl).saveAs(filename)
    await page.locator('.logo').click()
    await click('新建空白导图')
    await page.locator('input[accept*=xmind]').setInputFiles(filename)
    await page.waitForSelector('[data-node] image')
    const d = await state()
    assert.equal(d.root.c.at(-1).shape, 8)
    assert.equal(d.links[0][2].title, '调研结论')
    assert(d.root.c.at(-1).float.x > before.x + 120)
    assert.equal(d.pages.length, 1)
    assert.equal(d.root.c[0].boundaries[0].title, '调研维度')
    assert.equal(d.root.c[0].boundaries[0].ids.length, 3)
    assert.equal(d.root.c[1].c.at(-1).summaryRange, '(0,2)')
    assert.equal(d.root.c[1].c.at(-1).t, '卖点与定价')
  }
  await click('市场调研')
  const options = page.locator('.shapeGrid button')
  assert.equal(await options.count(), 27)
  for (let i = 0; i < 27; i++) {
    await options.nth(i).click()
    assert.equal((await state()).root.c[0].shape, i)
  }
  await options.first().click()
  const structures = page.locator('.right label').filter({ hasText: '分支结构' }).locator('select')
  for (const k of [4, 8, 11, 16, 26, 27, 28, 29, 30, 35]) {
    await structures.selectOption(String(k))
    assert.equal((await state()).root.c[0].layout, k)
    assert.equal(await page.locator('[data-node]').count(), 19)
  }
  await structures.selectOption('-1')
  await page.keyboard.press('Control+0')
  await click('细分人群画像')
  await page.keyboard.press('Alt+ArrowDown')
  assert.equal((await state()).root.c[0].c[1].t, '细分人群画像')
  await page.keyboard.press('Alt+ArrowUp')
  await text('用户需求分析').click({ modifiers: ['Control'] })
  await page.keyboard.press('Delete')
  assert.equal((await state()).root.c[0].c.length, 1)
  await page.keyboard.press('Control+z')
  assert.equal((await state()).root.c[0].c.length, 3)
  console.log('27 shapes, mixed layouts, group boundaries, summaries, reorder and multi delete passed')
  await click('市场调研')
  await page.evaluate(() => {
    const data = new DataTransfer()
    data.setData('text/plain', '款式方案\n\t备选 A\n\t备选 B')
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data }))
  })
  assert.equal((await state()).root.c[0].c.at(-1).c.length, 2)
  await page.keyboard.press('Control+z')
  await page
    .locator('input[accept*=xmind]')
    .setInputFiles({
      name: 'broken.xmind',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from([1, 2, 3]),
    })
  await page
    .getByText(/无法打开/)
    .first()
    .waitFor()
  assert.equal((await state()).root.c[0].c.length, 3)
  console.log('Indented paste and failed import preservation passed')
  assert.deepEqual(errors, [])
  console.log('Two sheets, relation metadata, node style, floating position, picture round trip passed')
} catch (e) {
  await page.screenshot({ path: 'verify/problem.png' })
  throw e
} finally {
  await browser.close()
}
